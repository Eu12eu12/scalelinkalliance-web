// Free AI Automation Assessment calls booked from the website.
const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  const Booking = sequelize.define('Booking', {
    id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
    startsAt: { type: DataTypes.DATE, allowNull: false },          // UTC
    durationMinutes: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 30 },
    // Set to the slot's ISO time while the booking is active, cleared when cancelled.
    // The unique index makes the database itself refuse a second booking for the same slot.
    slotKey: { type: DataTypes.STRING(40), allowNull: true, unique: true },
    status: { type: DataTypes.STRING(20), allowNull: false, defaultValue: 'confirmed' }, // confirmed | cancelled
    firstName: { type: DataTypes.STRING, allowNull: false },
    lastName: { type: DataTypes.STRING, allowNull: false },
    businessName: { type: DataTypes.STRING, allowNull: false },
    email: { type: DataTypes.STRING, allowNull: false },
    phone: { type: DataTypes.STRING, allowNull: false },
    websiteUrl: { type: DataTypes.STRING, allowNull: true },
    notes: { type: DataTypes.TEXT, allowNull: true },
    visitorTimeZone: { type: DataTypes.STRING(64), allowNull: true },
    manageToken: { type: DataTypes.STRING(64), allowNull: false, unique: true },
    leadId: { type: DataTypes.INTEGER, allowNull: true },
    cancelledAt: { type: DataTypes.DATE, allowNull: true }
  }, {
    tableName: 'bookings',
    timestamps: true
  });

  return Booking;
};
