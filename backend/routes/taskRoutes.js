import { Router } from 'express'
import { body, query } from 'express-validator'
import { deleteAttachment, downloadAttachment, getAttachment, loadAttachmentTask, uploadAttachment } from '../controllers/attachmentController.js'
import { createTask, deleteTask, exportTasks, getTask, listMyTasks, listTasks, updateTask } from '../controllers/taskController.js'
import { attachmentUpload } from '../middleware/attachmentUpload.js'
import { authenticate } from '../middleware/authMiddleware.js'
import { allowRoles } from '../middleware/roleMiddleware.js'
import { recordId, validate } from '../middleware/validate.js'

const statuses = ['pending', 'in-progress', 'completed']
const priorities = ['low', 'medium', 'high']
const title = () => body('title').isString().bail().trim().isLength({ min: 1, max: 180 })
const assignee = () => body('assignedTo').isString().bail().isMongoId()
const fields = () => [
  body('description').optional().isString().bail().trim().isLength({ max: 5000 }),
  body('priority').optional().isString().bail().isIn(priorities),
  body('status').optional().isString().bail().isIn(statuses),
  body('deadline').optional().isString().bail().isISO8601({ strict: true }).bail().toDate(),
]

const taskFilters = () => [
  query(['project', 'assignedTo']).optional().isString().bail().isMongoId(),
  query('status').optional().isString().bail().isIn(statuses),
  query('priority').optional().isString().bail().isIn(priorities),
  query('search').optional().isString().bail().trim().isLength({ min: 1, max: 120 }),
]

const taskQuery = () => validate(
  ...taskFilters(),
  query('sort').optional().isString().bail().isIn(['createdAt', 'deadline', 'title', 'updatedAt']),
  query('order').optional().isString().bail().isIn(['asc', 'desc']),
  query('page').optional().isString().bail().isInt({ min: 1, max: 100000 }).bail().toInt(),
  query('limit').optional().isString().bail().isInt({ min: 1, max: 100 }).bail().toInt(),
)

const router = Router()
const manage = allowRoles('admin', 'manager')
router.use(authenticate)
router.get('/export', validate(...taskFilters()), exportTasks)
router.get('/my-tasks', taskQuery(), listMyTasks)
router.route('/:id/attachment')
  .get(validate(recordId), loadAttachmentTask, getAttachment)
  .post(validate(recordId), loadAttachmentTask, attachmentUpload, authenticate, loadAttachmentTask, uploadAttachment)
  .delete(validate(recordId), loadAttachmentTask, deleteAttachment)
router.get('/:id/attachment/download', validate(recordId), loadAttachmentTask, downloadAttachment)
router.route('/')
  .get(taskQuery(), listTasks)
  .post(manage, validate(title(), body('project').isString().bail().isMongoId(), assignee(), ...fields()), createTask)
router.route('/:id')
  .get(validate(recordId), getTask)
  .put(validate(recordId, title().optional(), assignee().optional(), ...fields()), updateTask)
  .delete(manage, validate(recordId), deleteTask)

export default router
