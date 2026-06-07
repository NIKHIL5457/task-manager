const API_URL = '/api';

let currentFilter = 'all';
let currentSearch = '';
let draggedItem = null;

// DOM Elements
const taskListEl = document.getElementById('taskList');
const taskForm = document.getElementById('taskForm');
const titleInput = document.getElementById('titleInput');
const descriptionInput = document.getElementById('descriptionInput');
const dueDateInput = document.getElementById('dueDateInput');
const submitBtn = document.getElementById('submitBtn');
const searchInput = document.getElementById('searchInput');
const activeCountEl = document.getElementById('activeCount');
const completedCountEl = document.getElementById('completedCount');

// Toast notification
function showToast(message, type = 'success') {
  const toast = document.getElementById('toast');
  toast.textContent = message;
  toast.className = `toast ${type} show`;
  setTimeout(() => {
    toast.classList.remove('show');
  }, 3000);
}

// Fetch tasks with current filters
async function fetchTasks() {
  try {
    const params = new URLSearchParams();
    if (currentFilter !== 'all') params.append('status', currentFilter);
    if (currentSearch) params.append('search', currentSearch);
    
    const response = await fetch(`${API_URL}/tasks?${params}`);
    if (!response.ok) throw new Error('Failed to fetch tasks');
    const tasks = await response.json();
    renderTasks(tasks);
    updateStats(tasks);
  } catch (error) {
    showToast('Failed to load tasks', 'error');
    console.error(error);
  }
}

// Update active/completed counts
function updateStats(tasks) {
  const active = tasks.filter(t => !t.completed).length;
  const completed = tasks.filter(t => t.completed).length;
  activeCountEl.textContent = `Active: ${active}`;
  completedCountEl.textContent = `Completed: ${completed}`;
}

// Create task HTML
function createTaskElement(task, index) {
  const isOverdue = task.due_date && !task.completed && new Date(task.due_date) < new Date();
  
  const taskDiv = document.createElement('div');
  taskDiv.className = 'drag-item';
  taskDiv.draggable = true;
  taskDiv.setAttribute('data-id', task.id);
  taskDiv.setAttribute('data-index', index);
  
  taskDiv.innerHTML = `
    <div class="task-item ${task.completed ? 'completed' : ''} ${isOverdue ? 'overdue' : ''}">
      <div class="task-checkbox">
        <input type="checkbox" ${task.completed ? 'checked' : ''} class="task-complete">
      </div>
      <div class="task-content">
        <h3 class="task-title">${escapeHtml(task.title)}</h3>
        ${task.description ? `<p class="task-description">${escapeHtml(task.description)}</p>` : ''}
        ${task.due_date ? `
          <div class="task-due-date">
            <span>📅</span>
            <span class="${isOverdue ? 'overdue-text' : ''}">Due: ${new Date(task.due_date).toLocaleDateString()}</span>
          </div>
        ` : ''}
      </div>
      <div class="task-actions">
        <button class="edit-btn" title="Edit">✏️</button>
        <button class="delete-btn" title="Delete">🗑️</button>
      </div>
    </div>
  `;
  
  // Add event listeners
  const checkbox = taskDiv.querySelector('.task-complete');
  checkbox.addEventListener('change', () => toggleComplete(task.id, checkbox.checked));
  
  const editBtn = taskDiv.querySelector('.edit-btn');
  editBtn.addEventListener('click', () => showEditForm(taskDiv, task));
  
  const deleteBtn = taskDiv.querySelector('.delete-btn');
  deleteBtn.addEventListener('click', () => deleteTask(task.id));
  
  // Drag and drop events
  taskDiv.addEventListener('dragstart', handleDragStart);
  taskDiv.addEventListener('dragover', handleDragOver);
  taskDiv.addEventListener('drop', handleDrop);
  
  return taskDiv;
}

// Escape HTML to prevent XSS
function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

// Show edit form
function showEditForm(taskDiv, task) {
  const taskItem = taskDiv.querySelector('.task-item');
  const originalContent = taskItem.innerHTML;
  
  taskItem.classList.add('editing');
  taskItem.innerHTML = `
    <div class="task-edit-form">
      <input type="text" value="${escapeHtml(task.title)}" class="edit-title" placeholder="Task title">
      <textarea class="edit-description" placeholder="Description (optional)" rows="3">${escapeHtml(task.description || '')}</textarea>
      <input type="date" value="${task.due_date || ''}" class="edit-date">
      <div class="edit-actions">
        <button class="save-btn">Save</button>
        <button class="cancel-btn">Cancel</button>
      </div>
    </div>
  `;
  
  const saveBtn = taskItem.querySelector('.save-btn');
  const cancelBtn = taskItem.querySelector('.cancel-btn');
  const editTitle = taskItem.querySelector('.edit-title');
  const editDescription = taskItem.querySelector('.edit-description');
  const editDate = taskItem.querySelector('.edit-date');
  
  saveBtn.addEventListener('click', async () => {
    if (!editTitle.value.trim()) {
      showToast('Title is required', 'error');
      return;
    }
    await updateTask(task.id, {
      title: editTitle.value.trim(),
      description: editDescription.value,
      due_date: editDate.value
    });
  });
  
  cancelBtn.addEventListener('click', () => {
    taskItem.classList.remove('editing');
    taskItem.innerHTML = originalContent;
    // Reattach event listeners
    const newCheckbox = taskItem.querySelector('.task-complete');
    const newEditBtn = taskItem.querySelector('.edit-btn');
    const newDeleteBtn = taskItem.querySelector('.delete-btn');
    if (newCheckbox) newCheckbox.addEventListener('change', () => toggleComplete(task.id, newCheckbox.checked));
    if (newEditBtn) newEditBtn.addEventListener('click', () => showEditForm(taskDiv, task));
    if (newDeleteBtn) newDeleteBtn.addEventListener('click', () => deleteTask(task.id));
  });
}

// Toggle task completion
async function toggleComplete(id, completed) {
  try {
    const response = await fetch(`${API_URL}/tasks/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ completed })
    });
    if (!response.ok) throw new Error('Failed to update task');
    showToast('Task updated');
    fetchTasks();
  } catch (error) {
    showToast('Failed to update task', 'error');
  }
}

// Update task
async function updateTask(id, updates) {
  try {
    const response = await fetch(`${API_URL}/tasks/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updates)
    });
    if (!response.ok) throw new Error('Failed to update task');
    showToast('Task updated');
    fetchTasks();
  } catch (error) {
    showToast('Failed to update task', 'error');
  }
}

// Delete task
async function deleteTask(id) {
  if (!confirm('Are you sure you want to delete this task?')) return;
  
  try {
    const response = await fetch(`${API_URL}/tasks/${id}`, { method: 'DELETE' });
    if (!response.ok) throw new Error('Failed to delete task');
    showToast('Task deleted');
    fetchTasks();
  } catch (error) {
    showToast('Failed to delete task', 'error');
  }
}

// Render tasks list
function renderTasks(tasks) {
  if (tasks.length === 0) {
    taskListEl.innerHTML = `
      <div class="empty-state">
        <div class="empty-state-icon">📋</div>
        <h3>No tasks yet</h3>
        <p>Create your first task using the form above!</p>
      </div>
    `;
    return;
  }
  
  taskListEl.innerHTML = '';
  tasks.forEach((task, index) => {
    taskListEl.appendChild(createTaskElement(task, index));
  });
}

// Drag and drop handlers
function handleDragStart(e) {
  draggedItem = this;
  this.classList.add('dragging');
  e.dataTransfer.effectAllowed = 'move';
}

function handleDragOver(e) {
  e.preventDefault();
  e.dataTransfer.dropEffect = 'move';
}

async function handleDrop(e) {
  e.preventDefault();
  if (!draggedItem || draggedItem === this) return;
  
  const container = taskListEl;
  const items = [...container.children];
  const draggedIndex = items.indexOf(draggedItem);
  const targetIndex = items.indexOf(this);
  
  if (draggedIndex < targetIndex) {
    this.parentNode.insertBefore(draggedItem, this.nextSibling);
  } else {
    this.parentNode.insertBefore(draggedItem, this);
  }
  
  const reorderedTasks = [...container.children].map((item, idx) => ({
    id: parseInt(item.getAttribute('data-id')),
    order_position: idx
  }));
  
  try {
    const response = await fetch(`${API_URL}/tasks/reorder`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tasks: reorderedTasks })
    });
    if (!response.ok) throw new Error('Failed to reorder');
  } catch (error) {
    showToast('Failed to reorder tasks', 'error');
    fetchTasks(); // Reload to fix order
  }
  
  draggedItem.classList.remove('dragging');
  draggedItem = null;
}

// Create new task
async function createTask(title, description, due_date) {
  try {
    const response = await fetch(`${API_URL}/tasks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title, description, due_date })
    });
    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Failed to create task');
    }
    showToast('Task created successfully');
    fetchTasks();
    return true;
  } catch (error) {
    showToast(error.message, 'error');
    return false;
  }
}

// Form submission
taskForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  
  const title = titleInput.value.trim();
  if (!title) {
    showToast('Title is required', 'error');
    return;
  }
  
  submitBtn.disabled = true;
  submitBtn.textContent = 'Adding...';
  
  const success = await createTask(title, descriptionInput.value, dueDateInput.value);
  
  if (success) {
    titleInput.value = '';
    descriptionInput.value = '';
    dueDateInput.value = '';
  }
  
  submitBtn.disabled = false;
  submitBtn.textContent = '➕ Add Task';
});

// Filter buttons
document.querySelectorAll('.filter-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    currentFilter = btn.getAttribute('data-filter');
    fetchTasks();
  });
});

// Search input
searchInput.addEventListener('input', (e) => {
  currentSearch = e.target.value;
  fetchTasks();
});

// Initial load
fetchTasks();