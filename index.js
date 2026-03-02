const puppeteer = require("puppeteer");
const { Resend } = require("resend");

const mongoose = require("mongoose");
// const nodemailer = require("nodemailer");
const EventEmitter = require("events");
const getData = require("./actions");
require("dotenv").config();
const User = require("./schema");
const resend = new Resend(process.env.EMAIL);
const events = new EventEmitter();

// const transporter = nodemailer.createTransport({
//   service: "gmail",
//   auth: {
//     user: process.env.E_USER,
//     pass: process.env.E_PASS,
//   },
// });

function tasksFinished(email) {
  return {
    from: "GouniBot <support@gounibot.com>",
    to: email,
    subject: "Tasks done",
    html: `
    <div style="font-family: Arial, sans-serif; background-color: #f4f7f9; padding: 20px;">
      <div style="max-width: 600px; margin: auto; background-color: #ffffff; border: 1px solid #dddddd; border-radius: 8px; padding: 30px;">
        <h1 style="color: #2c3e50; font-size: 22px; margin-bottom: 20px;">
          GOUNI Bot to ${email}
        </h1>
        <p style="font-size: 16px; line-height: 1.5; color: #333333; margin-bottom: 16px;">
          Hi, this is to inform you that you have successfully booked a hostel.
        </p>
        <p style="font-size: 16px; line-height: 1.5; color: #333333; margin-bottom: 16px;">
          Please give us a review 
          <a href="gounibot.com/testimonials" > Click here</a>
        </p>

        <small style="display: block; margin-top: 20px; font-size: 14px; color: #777777;">
          For any inquiries, please feel free to contact us.
        </small>
        <footer style="margin-top: 30px; padding-top: 10px; border-top: 1px solid #eeeeee; font-size: 14px; color: #999999;">
          Thank you for choosing us!<br />
          &copy; 2025 GoUni Bot
        </footer>
      </div>
    </div>
   `,
  };
}

// Fixed clickLi function
const clickLi = async (page, content) => {
  try {
    const cleanContent = content
      .replace(/[^a-zA-Z0-9]/g, "")
      .replace("ROOM", "")
      .replace("HOSTEL", "");
    const success = await page.$$eval(
      "li.rs-dropdown-item",
      (divs, text) => {
        const target = divs.find((div) => {
          return div.textContent
            .replace(/[^a-zA-Z0-9]/g, "")
            .toUpperCase()
            .includes(text);
        });

        if (target) {
          target.click();
          return true;
        }
      },
      cleanContent.toUpperCase(),
    );

    if (!success) {
      return;
    }

    return true;
  } catch (error) {
    return false;
  }
};

async function runBot(user, page, commonDB) {
  try {
    await page.goto(process.env.LINK, {
      waitUntil: "networkidle0",
      timeout: 300000,
    });
    await page.locator("input[name='username']").fill(user.gouni_username);
    await page.locator("input[name='password']").fill(user.gouni_password);

    await page.click("button");
    const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    await delay(500);

    let errorMessage = await page.$$eval("div", (divs) => {
      let errorExists = divs.find((div) =>
        div.textContent.includes("Invalid Username or Password"),
      );
      return !!errorExists;
    });

    if (errorMessage) {
      return;
    }

    await page.waitForSelector("svg.menu", { timeout: 10000 });
    await page.click("svg.menu");

    await page.waitForSelector("a", { timeout: 10000 });

    const clickedSuccessfully = await page.$$eval("a", (links) => {
      const target = links.find((link) =>
        link.textContent.includes("Hostel Booking"),
      );
      if (target) {
        target.click();
        return true;
      }
      return false;
    });

    if (!clickedSuccessfully) {
      return;
    }

    const buttons = await page.$$("button");
    if (buttons.length < 6) {
      return;
    }

    await page.click("svg.menu");
    await buttons[1].click();

    await page.waitForSelector("ul.rs-dropdown-menu", { visible: true });

    let clickedLi = await clickLi(page, "Second Semeste", user);
    if (!clickedLi) {
      return;
    }

    await buttons[2].click();
    clickedLi = await clickLi(page, user.hostel, user);
    if (!clickedLi) {
      return;
    }

    events.emit("run");
    await buttons[3].click();
    clickedLi = await clickLi(page, user.block, user);
    if (!clickedLi) {
      return;
    }

    await buttons[4].click();
    clickedLi = await clickLi(page, user.room, user);
    if (!clickedLi) {
      return;
    }

    await buttons[5].click();
    clickedLi = await clickLi(page, user.bunk, user);
    if (!clickedLi) {
      return;
    }

    await buttons[6].click();

    // await delay(500);

    await User.updateOne({ email: user.email }, { done: true });
    commonDB.push(user.email);
    await resend.emails.send(tasksFinished(user.email));
    return user.email;
  } catch (error) {
    return;
  }
}
async function startBot(botId, commonDB, tempDB, defaultUser) {
  const browser = await puppeteer.launch({
    headless: true,
    slowMo: 0.02,
    args: [
      "--no-sandbox",
      "--disable-setuid-sandbox",
      "--disable-background-timer-throttling",
      "--disable-backgrounding-occluded-windows",
      "--disable-renderer-backgrounding",
    ],
  });
  const page = await browser.newPage();

  async function loop() {
    try {
      let users;
      if (botId < 3) {
        users =
          defaultUser && defaultUser.length > 0
            ? defaultUser
            : await getData(1);
      } else {
        users = await getData(-1);
      }

      if (users.length < 1) {
        return setTimeout(loop, 180000);
      }

      for (let user of users) {
        if (commonDB.includes(user.email) || tempDB.includes(user.email)) {
          continue;
        }
        tempDB.push(user.email);

        const result = await runBot(user, page, commonDB);
        if (result === process.env.USER) {
          defaultUser.pop();
          defaultUser.push(await getData(1));
        }
        console.log(new Date());

        await User.updateOne({ email: user.email }, { $inc: { count: 1 } });
        await page.evaluate(() => {
          localStorage.clear();
        });
        tempDB = tempDB.filter((u) => u !== user.email);
      }
    } catch (err) {
      console.error("Bot", botId, err);
    }

    setTimeout(loop, 180000);
  }

  loop();
}

mongoose
  .connect(process.env.DB)
  .then(async () => {
    try {
      const defaultInfo = process.env.USER;
      const defaultUser = [
        {
          email: defaultInfo,

          gouni_password: defaultInfo,
          gouni_username: defaultInfo,
          hostel: "OUR SAVIOUR",
          block: "BLOCK-A",
          room: "1",
          bunk: "LOWER_BUNK",
        },
      ];
      const commonDB = [];
      let tempDB = [];

      startBot(1, commonDB, tempDB, defaultUser);
      events.once("run", () => {
        startBot(3, commonDB, tempDB);
        setTimeout(() => startBot(2, commonDB, tempDB), 3000);
        setTimeout(() => startBot(0, commonDB, tempDB), 4000);
        setTimeout(() => startBot(4, commonDB, tempDB), 2000);
      });
      // const users = await User.find({ gouni_password: null });

      // for (const user of users) {
      //   console.log(user.email);

      //   await resend.emails.send({
      //     to: user.email,
      //     from: "GouniBot <support@gounibot.com>",
      //     subject: "Account Update Required",
      //     html: `
      //   <div style="font-family: Arial; padding:20px;">
      //         <div style="max-width: 600px; margin: auto; background-color: #ffffff; border: 1px solid #dddddd; border-radius: 8px; padding: 30px;">

      //     <h2 style="color: #2c3e50; font-size: 22px; margin-bottom: 20px;">
      //       Hello ${user.email}
      //     </h2>
      //     <p style="font-size: 16px; line-height: 1.5; color: #333333; margin-bottom: 16px;">
      //       We noticed you haven’t updated your GouniBot account with hostel info.
      //     </p>
      //     <p style="font-size: 16px; line-height: 1.5; color: #333333; margin-bottom: 16px;">
      //      Please note that these information, are necessary to book your desire hostel
      //     </p>
      //     <b> Kindly <a href="https://gounibot.com">Click here</a> to complete registration</b>
      //     <footer style="margin-top: 30px; padding-top: 10px; border-top: 1px solid #eeeeee; font-size: 14px; color: #999999;">
      //       Best Regard
      //         From the Bot Team
      //         https://gounibot.com
      //       </footer>
      //     </div>
      //   </div>
      // `,
      //   });
      // }
    } catch (err) {
      console.log("TOP", err.message);
    }
  })
  .catch((err) => {
    console.log(err.message);
  });
