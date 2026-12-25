import mongoose from 'mongoose'

const projectSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 150 },
  description: { type: String, trim: true, maxlength: 5000, default: '' },
  manager: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  members: { type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }], default: [], index: true },
  status: { type: String, enum: ['planning', 'active', 'completed', 'on-hold'], default: 'planning', required: true },
  startDate: Date,
  deadline: Date,
}, { timestamps: true, optimisticConcurrency: true })

export default mongoose.model('Project', projectSchema)
