import express from 'express';
import cors from 'cors';
import sqlite3 from 'sqlite3';
import { open } from 'sqlite';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import path from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '../frontend')));

// Initialize database
let db;
async function initDB() {
  db = await open({
    filename: join(__dirname, 'tasks.db'),
    driver: sqlite3.Database
  });
  
  await db.exec(`
    CREATE TABLE IF NOT EXISTS tasks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      description TEXT,
      due_date TEXT,
      completed INTEGER DEFAULT 0,
      order_position INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);
}
await initDB();

// GET all tasks with filters
app.get('/api/tasks', async (req, res) => {
  try {
    const { status, search } = req.query;
    let query = 'SELECT * FROM tasks';
    const params = [];
    const conditions = [];

    if (status === 'active') conditions.push('completed = 0');
    if (status === 'completed') conditions.push('completed = 1');
    if (search?.trim()) {
      conditions.push('title LIKE ?');
      params.push(`%${search}%`);
    }
    if (conditions.length) query += ' WHERE ' + conditions.join(' AND ');
    query += ' ORDER BY order_position ASC, created_at DESC';
    
    const tasks = await db.all(query, params);
    res.json(tasks);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch tasks' });
  }
});

// POST create task
app.post('/api/tasks', async (req, res) => {
  try {
    const { title, description, due_date } = req.body;
    if (!title?.trim()) return res.status(400).json({ error: 'Title required' });
    
    const maxOrder = await db.get('SELECT MAX(order_position) as max FROM tasks');
    const order_position = (maxOrder?.max ?? -1) + 1;
    
    const result = await db.run(
      'INSERT INTO tasks (title, description, due_date, order_position) VALUES (?, ?, ?, ?)',
      [title.trim(), description || null, due_date || null, order_position]
    );
    
    const newTask = await db.get('SELECT * FROM tasks WHERE id = ?', result.lastID);
    res.status(201).json(newTask);
  } catch (error) {
    res.status(500).json({ error: 'Failed to create task' });
  }
});

// PUT update task
app.put('/api/tasks/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { title, description, due_date, completed } = req.body;
    
    const updates = [];
    const params = [];
    
    if (title !== undefined) updates.push('title = ?'), params.push(title.trim());
    if (description !== undefined) updates.push('description = ?'), params.push(description || null);
    if (due_date !== undefined) updates.push('due_date = ?'), params.push(due_date || null);
    if (completed !== undefined) updates.push('completed = ?'), params.push(completed ? 1 : 0);
    
    params.push(id);
    await db.run(`UPDATE tasks SET ${updates.join(', ')} WHERE id = ?`, params);
    
    const updatedTask = await db.get('SELECT * FROM tasks WHERE id = ?', id);
    res.json(updatedTask);
  } catch (error) {
    res.status(500).json({ error: 'Failed to update task' });
  }
});

// DELETE task
app.delete('/api/tasks/:id', async (req, res) => {
  try {
    await db.run('DELETE FROM tasks WHERE id = ?', req.params.id);
    res.status(204).send();
  } catch (error) {
    res.status(500).json({ error: 'Failed to delete task' });
  }
});

// PUT reorder tasks
app.put('/api/tasks/reorder', async (req, res) => {
  try {
    const { tasks } = req.body;
    for (const task of tasks) {
      await db.run('UPDATE tasks SET order_position = ? WHERE id = ?', [task.order_position, task.id]);
    }
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: 'Failed to reorder tasks' });
  }
});
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '../frontend/index.html'));
});


app.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`));