import mongoose from 'mongoose';
const { Schema } = mongoose;

export const CATEGORIES = ['Electronics', 'Books', 'Clothing', 'Home'];
export const ORDER_STATUSES = ['placed', 'shipped', 'delivered', 'cancelled'];

const userSchema = new Schema({
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  password: { type: String, required: true },
  role: { type: String, enum: ['user', 'admin'], default: 'user' },
  phone: { type: String, default: '' },
  address: { type: String, default: '' },
}, { timestamps: true });

const productSchema = new Schema({
  name: { type: String, required: true, trim: true },
  description: { type: String, default: '' },
  price: { type: Number, required: true, min: 0.01 },
  stock: { type: Number, required: true, min: 0, default: 0 },
  category: { type: String, enum: CATEGORIES, required: true },
  rating: { type: Number, default: 0 },
  reviewCount: { type: Number, default: 0 },
}, { timestamps: true });

const cartSchema = new Schema({
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
  items: [{
    product: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
    qty: { type: Number, required: true, min: 1 },
  }],
}, { timestamps: true });

const orderSchema = new Schema({
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  items: [{
    product: { type: Schema.Types.ObjectId, ref: 'Product' },
    name: String, price: Number, qty: Number,
  }],
  subtotal: Number, discount: { type: Number, default: 0 }, shipping: Number, tax: Number, total: Number,
  coupon: { type: String, default: '' },
  shippingAddress: { fullName: String, street: String, city: String, zip: String, phone: String },
  paymentMethod: { type: String, enum: ['card', 'cod'], required: true },
  status: { type: String, enum: ORDER_STATUSES, default: 'placed' },
}, { timestamps: true });

const reviewSchema = new Schema({
  product: { type: Schema.Types.ObjectId, ref: 'Product', required: true, index: true },
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  userName: String,
  rating: { type: Number, min: 1, max: 5, required: true },
  comment: { type: String, default: '' },
}, { timestamps: true });
reviewSchema.index({ product: 1, user: 1 }, { unique: true });

export const User = mongoose.model('User', userSchema);
export const Product = mongoose.model('Product', productSchema);
export const Cart = mongoose.model('Cart', cartSchema);
export const Order = mongoose.model('Order', orderSchema);
export const Review = mongoose.model('Review', reviewSchema);
