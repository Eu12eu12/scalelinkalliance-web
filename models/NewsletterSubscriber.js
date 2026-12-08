// models/NewsletterSubscriber.js
// Email signups from the Resources page. The table is created by
// db.sequelize.sync() on server start, like the other models.

const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  const NewsletterSubscriber = sequelize.define('NewsletterSubscriber', {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
    },
    email: {
      type: DataTypes.STRING,
      allowNull: false,
      unique: true,
      validate: { isEmail: true },
    },
    firstName: {
      type: DataTypes.STRING,
      allowNull: true,
      defaultValue: '',
    },
    source: {
      type: DataTypes.STRING,
      allowNull: true,
      defaultValue: 'resources_page',
    },
    status: {
      type: DataTypes.STRING,
      allowNull: false,
      defaultValue: 'subscribed', // 'subscribed' or 'unsubscribed'
    },
  }, {
    timestamps: true,
  });

  return NewsletterSubscriber;
};
