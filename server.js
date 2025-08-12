const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const bcrypt = require('bcrypt');
const session = require('express-session');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));
app.use(express.static('public'));

// Настройка сессий
app.use(session({
    secret: 'your-secret-key-change-in-production',
    resave: false,
    saveUninitialized: false,
    cookie: { 
        secure: false, // установить true для HTTPS
        maxAge: 24 * 60 * 60 * 1000 // 24 часа
    }
}));

// Инициализация базы данных
const db = new sqlite3.Database('charts_app.db');

// Создание таблиц
db.serialize(() => {
    // Таблица пользователей
    db.run(`CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT UNIQUE NOT NULL,
        email TEXT UNIQUE NOT NULL,
        password TEXT NOT NULL,
        role TEXT DEFAULT 'user',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        is_active BOOLEAN DEFAULT 1
    )`);

    // Таблица проектов диаграмм
    db.run(`CREATE TABLE IF NOT EXISTS chart_projects (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        title TEXT NOT NULL,
        description TEXT,
        chart_data TEXT NOT NULL,
        is_public BOOLEAN DEFAULT 0,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users (id)
    )`);

    // Создание админа по умолчанию
    const adminPassword = bcrypt.hashSync('admin123', 10);
    db.run(`INSERT OR IGNORE INTO users (username, email, password, role) 
            VALUES ('admin', 'admin@charts.com', ?, 'admin')`, [adminPassword]);
});

// Middleware для проверки авторизации
const requireAuth = (req, res, next) => {
    if (!req.session.userId) {
        return res.redirect('/login');
    }
    next();
};

// Middleware для проверки роли админа
const requireAdmin = (req, res, next) => {
    if (!req.session.userId || req.session.userRole !== 'admin') {
        return res.status(403).json({ error: 'Доступ запрещен' });
    }
    next();
};

// API маршруты
// Авторизация
app.post('/api/login', (req, res) => {
    const { email, password } = req.body; // ← теперь получаем email
    
    console.log('Попытка входа с email:', email);
    
    // Ищем пользователя по email вместо username
    db.get('SELECT * FROM users WHERE email = ? AND is_active = 1', [email], (err, user) => {
        if (err) {
            console.error('Ошибка базы данных:', err);
            return res.status(500).json({ error: 'Ошибка сервера' });
        }
        
        if (!user) {
            console.log('Пользователь не найден:', email);
            return res.status(401).json({ 
                success: false,
                error: 'Пользователь с таким email не найден' 
            });
        }
        
        bcrypt.compare(password, user.password, (err, result) => {
            if (err) {
                console.error('Ошибка сравнения паролей:', err);
                return res.status(500).json({ error: 'Ошибка сервера' });
            }
            
            if (!result) {
                console.log('Неверный пароль для:', email);
                return res.status(401).json({ 
                    success: false,
                    error: 'Неверный пароль' 
                });
            }
            
            // Успешная авторизация
            req.session.userId = user.id;
            req.session.username = user.username;
            req.session.userRole = user.role;
            
            console.log('Успешный вход:', email);
            
            res.json({ 
                success: true, 
                user: { 
                    id: user.id, 
                    username: user.username,
                    email: user.email,
                    role: user.role 
                } 
            });
        });
    });
});

// Выход
app.post('/api/logout', (req, res) => {
    req.session.destroy();
    res.json({ success: true });
});

// Получение информации о текущем пользователе
app.get('/api/user', requireAuth, (req, res) => {
    db.get('SELECT id, username, email, role FROM users WHERE id = ?', [req.session.userId], (err, user) => {
        if (err || !user) {
            return res.status(404).json({ error: 'Пользователь не найден' });
        }
        res.json(user);
    });
});

// Сохранение проекта диаграмм
app.post('/api/projects', requireAuth, (req, res) => {
    const { title, description, chartData, isPublic } = req.body;
    
    db.run(`INSERT INTO chart_projects (user_id, title, description, chart_data, is_public, updated_at) 
            VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP)`,
        [req.session.userId, title, description, JSON.stringify(chartData), isPublic ? 1 : 0],
        function(err) {
            if (err) {
                return res.status(500).json({ error: 'Ошибка сохранения проекта' });
            }
            res.json({ success: true, projectId: this.lastID });
        }
    );
});

// Обновление проекта
app.put('/api/projects/:id', requireAuth, (req, res) => {
    const { title, description, chartData, isPublic } = req.body;
    const projectId = req.params.id;
    
    // Проверка прав доступа
    db.get('SELECT user_id FROM chart_projects WHERE id = ?', [projectId], (err, project) => {
        if (err || !project) {
            return res.status(404).json({ error: 'Проект не найден' });
        }
        
        if (project.user_id !== req.session.userId && req.session.userRole !== 'admin') {
            return res.status(403).json({ error: 'Нет прав для редактирования' });
        }
        
        db.run(`UPDATE chart_projects 
                SET title = ?, description = ?, chart_data = ?, is_public = ?, updated_at = CURRENT_TIMESTAMP 
                WHERE id = ?`,
            [title, description, JSON.stringify(chartData), isPublic ? 1 : 0, projectId],
            (err) => {
                if (err) {
                    return res.status(500).json({ error: 'Ошибка обновления проекта' });
                }
                res.json({ success: true });
            }
        );
    });
});

// Получение проектов пользователя
app.get('/api/projects', requireAuth, (req, res) => {
    db.all(`SELECT id, title, description, is_public, created_at, updated_at 
            FROM chart_projects WHERE user_id = ? ORDER BY updated_at DESC`,
        [req.session.userId],
        (err, projects) => {
            if (err) {
                return res.status(500).json({ error: 'Ошибка получения проектов' });
            }
            res.json(projects);
        }
    );
});

// Получение конкретного проекта
app.get('/api/projects/:id', (req, res) => {
    const projectId = req.params.id;
    
    db.get(`SELECT p.*, u.username 
            FROM chart_projects p 
            JOIN users u ON p.user_id = u.id 
            WHERE p.id = ?`, [projectId], (err, project) => {
        if (err || !project) {
            return res.status(404).json({ error: 'Проект не найден' });
        }
        
        // Проверка доступа: публичный проект или владелец/админ
        const hasAccess = project.is_public || 
                         (req.session.userId && 
                          (project.user_id === req.session.userId || req.session.userRole === 'admin'));
        
        if (!hasAccess) {
            return res.status(403).json({ error: 'Нет доступа к проекту' });
        }
        
        const canEdit = req.session.userId && 
                       (project.user_id === req.session.userId || req.session.userRole === 'admin');
        
        res.json({
            ...project,
            chart_data: JSON.parse(project.chart_data),
            canEdit: canEdit
        });
    });
});

// Удаление проекта
app.delete('/api/projects/:id', requireAuth, (req, res) => {
    const projectId = req.params.id;
    
    db.get('SELECT user_id FROM chart_projects WHERE id = ?', [projectId], (err, project) => {
        if (err || !project) {
            return res.status(404).json({ error: 'Проект не найден' });
        }
        
        if (project.user_id !== req.session.userId && req.session.userRole !== 'admin') {
            return res.status(403).json({ error: 'Нет прав для удаления' });
        }
        
        db.run('DELETE FROM chart_projects WHERE id = ?', [projectId], (err) => {
            if (err) {
                return res.status(500).json({ error: 'Ошибка удаления проекта' });
            }
            res.json({ success: true });
        });
    });
});

// Получение всех публичных проектов
app.get('/api/public-projects', (req, res) => {
    db.all(`SELECT p.id, p.title, p.description, p.created_at, p.updated_at, u.username 
            FROM chart_projects p 
            JOIN users u ON p.user_id = u.id 
            WHERE p.is_public = 1 
            ORDER BY p.updated_at DESC`,
        (err, projects) => {
            if (err) {
                return res.status(500).json({ error: 'Ошибка получения проектов' });
            }
            res.json(projects);
        }
    );
});

// Админские маршруты
// Получение всех пользователей
app.get('/api/admin/users', requireAdmin, (req, res) => {
    db.all('SELECT id, username, email, role, created_at, is_active FROM users ORDER BY created_at DESC',
        (err, users) => {
            if (err) {
                return res.status(500).json({ error: 'Ошибка получения пользователей' });
            }
            res.json(users);
        }
    );
});

// Создание пользователя
app.post('/api/admin/users', requireAdmin, (req, res) => {
    const { username, email, password, role } = req.body;
    
    bcrypt.hash(password, 10, (err, hashedPassword) => {
        if (err) {
            return res.status(500).json({ error: 'Ошибка хеширования пароля' });
        }
        
        db.run('INSERT INTO users (username, email, password, role) VALUES (?, ?, ?, ?)',
            [username, email, hashedPassword, role || 'user'],
            function(err) {
                if (err) {
                    if (err.code === 'SQLITE_CONSTRAINT') {
                        return res.status(400).json({ error: 'Пользователь с таким именем уже существует' });
                    }
                    return res.status(500).json({ error: 'Ошибка создания пользователя' });
                }
                res.json({ success: true, userId: this.lastID });
            }
        );
    });
});

// Обновление пользователя
app.put('/api/admin/users/:id', requireAdmin, (req, res) => {
    const { username, email, role, isActive } = req.body;
    const userId = req.params.id;
    
    db.run('UPDATE users SET username = ?, email = ?, role = ?, is_active = ? WHERE id = ?',
        [username, email, role, isActive ? 1 : 0, userId],
        (err) => {
            if (err) {
                return res.status(500).json({ error: 'Ошибка обновления пользователя' });
            }
            res.json({ success: true });
        }
    );
});

// Получение всех проектов (админ)
app.get('/api/admin/projects', requireAdmin, (req, res) => {
    db.all(`SELECT p.*, u.username 
            FROM chart_projects p 
            JOIN users u ON p.user_id = u.id 
            ORDER BY p.updated_at DESC`,
        (err, projects) => {
            if (err) {
                return res.status(500).json({ error: 'Ошибка получения проектов' });
            }
            res.json(projects);
        }
    );
});

// Маршруты для HTML страниц
app.get('/', (req, res) => {
    if (req.session.userId) {
        res.redirect('/constructor');
    } else {
        res.redirect('/login');
    }
});

app.get('/login', (req, res) => {
    if (req.session.userId) {
        res.redirect('/constructor');
    } else {
        res.sendFile(path.join(__dirname, 'public', 'login.html'));
    }
});

app.get('/constructor', requireAuth, (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'constructor.html'));
});

app.get('/admin', requireAuth, (req, res) => {
    if (req.session.userRole !== 'admin') {
        return res.status(403).send('Доступ запрещен');
    }
    res.sendFile(path.join(__dirname, 'public', 'admin.html'));
});

app.get('/view/:id', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'view.html'));
});

app.get('/gallery', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'gallery.html'));
});

// Запуск сервера
app.listen(PORT, () => {
    console.log(`🚀 Сервер запущен на порту ${PORT}`);
    console.log(`📊 Конструктор диаграмм доступен по адресу: http://localhost:${PORT}`);
    console.log(`👤 Админ: username: admin, password: admin123`);
});
