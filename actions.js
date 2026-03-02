const User = require("./schema");

async function getData(sort) {
  return await User.find(
    {
      done: false,
      gouni_username: { $nin: [null, ""] },
    },
    {
      _id: 0,
      password: 0,
      count: 0,
      modifiedDate: 0,
      faculty: 0,
      portalOpened: 0,
      done: 0,
      whatsapp_number: 0,
      created_at: 0,
    },
  ).sort({ created_at: sort });
}

module.exports = getData;
