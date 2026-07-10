export default function teacherAuth(req, res, next) {
  if (!process.env.TEACHER_PASSWORD) {
    console.error('TEACHER_PASSWORD not set')
    return res.status(500).json({ error: 'server_misconfigured' })
  }
  const authHeader = req.headers.authorization
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'unauthorized' })
  }
  const token = authHeader.slice(7)
  if (token !== process.env.TEACHER_PASSWORD) {
    return res.status(401).json({ error: 'unauthorized' })
  }
  next()
}
