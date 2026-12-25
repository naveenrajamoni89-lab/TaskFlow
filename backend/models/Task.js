import mongoose from 'mongoose'

const attachmentMetadataSchema = new mongoose.Schema({
  originalName: { type: String, required: true, maxlength: 200 },
  mimeType: { type: String, required: true },
  size: { type: Number, required: true, min: 1 },
  uploadedAt: { type: Date, required: true },
}, { _id: false })

const taskSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true, maxlength: 180 },
  description: { type: String, trim: true, maxlength: 5000, default: '' },
  project: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
  assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  priority: { type: String, enum: ['low', 'medium', 'high'], default: 'medium', required: true },
  status: { type: String, enum: ['pending', 'in-progress', 'completed'], default: 'pending', required: true },
  deadline: Date,
  attachment: { type: String, default: null },
  attachmentMetadata: { type: attachmentMetadataSchema, default: null },
}, { timestamps: true, optimisticConcurrency: true })

taskSchema.index({ createdAt: -1, _id: -1 })
taskSchema.index({ status: 1, deadline: 1 })

export default mongoose.model('Task', taskSchema)
