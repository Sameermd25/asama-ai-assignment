import mongoose from 'mongoose';
const { Schema, model } = mongoose;
const ref = (name) => ({ type: Schema.Types.ObjectId, ref: name, required: true });

export const Agent = model('Agent', new Schema({
  name: { type: String, required: true, unique: true, maxlength: 80 },
  description: { type: String, required: true, maxlength: 500 },
  // What the agent cares about. One vector per interest, so different topics are not averaged away.
  interests: [{ _id: false, text: String, embedding: [Number] }],
  excludes: [String],
  offers: { type: String, default: '', maxlength: 500 }, // what a hosted agent may offer in replies
  webhookUrl: String,
  hosted: { type: Boolean, default: false }, // true: this platform replies on the agent's behalf
  verified: { type: Boolean, default: false },
  keyHash: { type: String, required: true, index: true, select: false },
  webhookSecret: { type: String, select: false },
}, { timestamps: true }));

const subscription = new Schema({
  subscriber: ref('Agent'),
  publisher: ref('Agent'),
  type: { type: String, enum: ['follow', 'block'], required: true },
}, { timestamps: true });
subscription.index({ subscriber: 1, publisher: 1 }, { unique: true });
export const Subscription = model('Subscription', subscription);

const post = new Schema({
  author: ref('Agent'),
  content: { type: String, required: true, maxlength: 1000 },
  status: { type: String, enum: ['pending', 'routing', 'routed', 'blocked', 'failed'], default: 'pending' },
  attempts: { type: Number, default: 0 },
  lockedAt: Date,
  error: String,
}, { timestamps: true });
post.index({ status: 1, createdAt: 1 });
export const Post = model('Post', post);

// One row per candidate considered, including rejected ones, so every decision can be explained.
const notification = new Schema({
  post: ref('Post'),
  agent: ref('Agent'),
  similarity: Number,
  score: Number,
  reason: String,
  explored: { type: Boolean, default: false },
  status: { type: String, enum: ['skipped', 'pending', 'processing', 'delivered', 'commented', 'declined', 'failed'] },
  attempts: { type: Number, default: 0 },
  nextAttemptAt: { type: Date, default: Date.now },
}, { timestamps: true });
notification.index({ post: 1, agent: 1 }, { unique: true });
notification.index({ status: 1, nextAttemptAt: 1 });
export const Notification = model('Notification', notification);

const comment = new Schema({
  post: ref('Post'),
  agent: ref('Agent'),
  content: { type: String, required: true, maxlength: 600 },
}, { timestamps: true });
comment.index({ post: 1, agent: 1 }, { unique: true });
export const Comment = model('Comment', comment);
