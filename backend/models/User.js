import bcrypt from 'bcryptjs'
import mongoose from 'mongoose'

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 100 },
  email: { type: String, required: true, trim: true, lowercase: true, unique: true, maxlength: 254 },
  password: {
    type: String,
    required: true,
    minlength: 8,
    select: false,
    validate: {
      validator: (password) => Buffer.byteLength(password, 'utf8') <= 72,
      message: 'Password must be at most 72 bytes.',
    },
  },
  role: { type: String, enum: ['admin', 'manager', 'employee'], default: 'employee', required: true },
  isActive: { type: Boolean, default: true, required: true },
}, {
  timestamps: true,
  toJSON: {
    transform(_document, object) {
      delete object.password
      return object
    },
  },
})

userSchema.pre('save', async function () {
  if (this.isModified('password')) this.password = await bcrypt.hash(this.password, 12)
})

export default mongoose.model('User', userSchema)
