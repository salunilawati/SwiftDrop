import mongoose from 'mongoose';

const { Schema, model } = mongoose;

// Common text validation
const text = {
  type: String,
  required: true,
  trim: true,
  maxlength: 200,
};

// User Schema
export const User = model(
  'User',
  new Schema(
    {
      name: text,

      profilePicture: {
        type: String,
        maxlength: 100_000,
        default: '',
      },

      phone: {
        ...text,
        match: /^9\d{9}$/,
      },

      email: {
        ...text,
        unique: true,
        lowercase: true,
        match: /^\S+@\S+\.\S+$/,
      },

      password: {
        type: String,
        required: true,
        select: false,
      },

      role: {
        type: String,
        enum: ['customer', 'rider', 'admin'],
        default: 'customer',
      },

      status: {
        type: String,
        enum: ['pending', 'active', 'rejected', 'suspended'],
        default: 'active',
      },

      area: String,
      vehicle: String,
      license: String,

      available: {
        type: Boolean,
        default: false,
      },
    },
    { timestamps: true },
  ),
);

// Order Statuses
export const STATUSES = [
  'Pending',
  'Assigned',
  'Accepted',
  'Picked Up',
  'In Transit',
  'Delivered',
  'Cancelled',
];

// Order Schema
export const Order = model(
  'Order',
  new Schema(
    {
      customer: {
        type: Schema.Types.ObjectId,
        ref: 'User',
        required: true,
      },

      rider: {
        type: Schema.Types.ObjectId,
        ref: 'User',
      },

      rejectedBy: [Schema.Types.ObjectId],

      senderName: text,
      senderPhone: text,

      receiverName: text,
      receiverPhone: text,

      pickupArea: text,
      pickupAddress: text,
      pickupCoordinates: {
        lat: { type: Number, min: -90, max: 90 },
        lng: { type: Number, min: -180, max: 180 },
      },

      dropArea: text,
      dropAddress: text,
      dropoffCoordinates: {
        lat: { type: Number, min: -90, max: 90 },
        lng: { type: Number, min: -180, max: 180 },
      },

      parcelType: text,

      description: {
        type: String,
        maxlength: 500,
      },

      weight: {
        type: Number,
        required: true,
        min: 0.1,
        max: 20,
      },

      distance: Number,
      route: [String],
      fare: Number,

      status: {
        type: String,
        enum: STATUSES,
        default: 'Pending',
      },

      otp: {
        type: String,
        select: false,
      },

      otpTries: {
        type: Number,
        default: 0,
      },

      otpLockedUntil: Date,

      cancelledAt: Date,
      cancelledBy: {
        type: Schema.Types.ObjectId,
        ref: 'User',
      },
      cancellationReason: {
        type: String,
        maxlength: 300,
      },

      paymentMethod: {
        type: String,
        enum: ['COD', 'Khalti', 'eSewa'],
      },
      paymentStatus: {
        type: String,
        enum: ['Pending', 'Paid', 'Failed'],
      },
      totalAmount: {
        type: Number,
        min: 0,
      },
      amountCollected: {
        type: Number,
        min: 0,
        default: 0,
      },
      collectedBy: {
        type: Schema.Types.ObjectId,
        ref: 'User',
      },
      collectedAt: Date,
      amountRemitted: {
        type: Number,
        min: 0,
        default: 0,
      },
      remittedBy: {
        type: Schema.Types.ObjectId,
        ref: 'User',
      },
      remittedAt: Date,

      deliveredAt: Date,
    },
    { timestamps: true },
  ),
);
