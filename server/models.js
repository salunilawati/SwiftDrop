
import mongoose from 'mongoose';

const { Schema, model } = mongoose;

// Common text validation
const text = {
  type: String,
  required: true,
  trim: true,
  maxlength: 200
};

// User Schema
export const User = model(
  'User',
  new Schema(
    {
      name: text,

      phone: {
        ...text,
        match: /^9\d{9}$/
      },

      email: {
        ...text,
        unique: true,
        lowercase: true,
        match: /^\S+@\S+\.\S+$/
      },

      password: {
        type: String,
        required: true,
        select: false
      },

      role: {
        type: String,
        enum: ['customer', 'rider', 'admin'],
        default: 'customer'
      },

      status: {
        type: String,
        enum: ['pending', 'active', 'rejected', 'suspended'],
        default: 'active'
      },

      area: String,
      vehicle: String,
      license: String,

      available: {
        type: Boolean,
        default: false
      }
    },
    { timestamps: true }
  )
);


// Order Statuses
export const STATUSES = [
  'Pending',
  'Assigned',
  'Accepted',
  'Picked Up',
  'In Transit',
  'Delivered'
];


// Order Schema
export const Order = model(
  'Order',
  new Schema(
    {
      customer: {
        type: Schema.Types.ObjectId,
        ref: 'User',
        required: true
      },

      rider: {
        type: Schema.Types.ObjectId,
        ref: 'User'
      },

      rejectedBy: [Schema.Types.ObjectId],

      senderName: text,
      senderPhone: text,

      receiverName: text,
      receiverPhone: text,

      pickupArea: text,
      pickupAddress: text,

      dropArea: text,
      dropAddress: text,

      parcelType: text,

      description: {
        type: String,
        maxlength: 500
      },

      weight: {
        type: Number,
        required: true,
        min: 0.1,
        max: 20
      },

      distance: Number,
      route: [String],
      fare: Number,

      status: {
        type: String,
        enum: STATUSES,
        default: 'Pending'
      },

      otp: String,

      otpTries: {
        type: Number,
        default: 0
      },

      deliveredAt: Date
    },
    { timestamps: true }
  )
);
