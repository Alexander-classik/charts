// app.js или routes.js

// 1. Получить пользователей с публичными проектами
app.get('/api/users-with-public-projects', async (req, res) => {
    try {
        const query = `
            SELECT 
                u.id as user_id,
                u.username,
                u.role,
                COUNT(p.id) as public_projects_count,
                MAX(p.updated_at) as last_activity
            FROM users u
            INNER JOIN projects p ON u.id = p.user_id AND p.is_public = 1
            GROUP BY u.id, u.username, u.role
            ORDER BY public_projects_count DESC, u.username ASC
        `;
        
        const users = await db.query(query);
        
        const result = users.map(user => ({
            user_id: user.user_id,
            username: user.username,
            role: user.role || 'user',
            public_projects_count: parseInt(user.public_projects_count) || 0,
            total_charts_count: 0, // Можно подсчитать отдельно
            last_activity: user.last_activity
        }));
        
        res.json(result);
        
    } catch (error) {
        console.error('Ошибка получения пользователей:', error);
        res.status(500).json({ 
            error: 'Ошибка сервера при получении пользователей' 
        });
    }
});

// 2. Получить публичные проекты конкретного пользователя
app.get('/api/user-public-projects/:userId', async (req, res) => {
    try {
        const userId = parseInt(req.params.userId);
        
        console.log('📊 Запрос проектов для пользователя ID:', userId);
        
        if (!userId || isNaN(userId)) {
            return res.status(400).json({ error: 'Некорректный ID пользователя' });
        }
        
        const userQuery = 'SELECT id, username, role FROM users WHERE id = ?';
        const userResults = await db.query(userQuery, [userId]);
        
        if (userResults.length === 0) {
            return res.status(404).json({ error: 'Пользователь не найден' });
        }
        
        const userInfo = userResults[0];
        console.log('👤 Найден пользователь:', userInfo);
        
        const projectsQuery = `
            SELECT 
                id, title, description, chart_data, 
                created_at, updated_at, is_public
            FROM projects 
            WHERE user_id = ? AND is_public = 1
            ORDER BY updated_at DESC
        `;
        
        const projects = await db.query(projectsQuery, [userId]);
        console.log('📋 Найдено проектов:', projects.length);
        
        res.json({
            userInfo: {
                user_id: userInfo.id,
                username: userInfo.username,
                role: userInfo.role || 'user'
            },
            projects: projects.map(project => ({
                id: project.id,
                title: project.title,
                description: project.description,
                chart_data: typeof project.chart_data === 'string' 
                    ? JSON.parse(project.chart_data) 
                    : project.chart_data,
                created_at: project.created_at,
                updated_at: project.updated_at,
                is_public: project.is_public
            }))
        });
        
    } catch (error) {
        console.error('❌ Ошибка получения проектов пользователя:', error);
        res.status(500).json({ 
            error: 'Ошибка сервера при получении проектов',
            details: error.message 
        });
    }
});
app.get('/api/debug/users', async (req, res) => {
    try {
        console.log('🔍 Отладка: запрос всех пользователей');
        const query = 'SELECT * FROM users ORDER BY id';
        const users = await db.query(query);
        console.log('👥 Найдено пользователей:', users.length);
        res.json(users);
    } catch (error) {
        console.error('❌ Ошибка получения пользователей:', error);
        res.status(500).json({ error: error.message, stack: error.stack });
    }
});

app.get('/api/debug/projects', async (req, res) => {
    try {
        console.log('🔍 Отладка: запрос всех проектов');
        const query = 'SELECT * FROM projects ORDER BY id';
        const projects = await db.query(query);
        console.log('📊 Найдено проектов:', projects.length);
        res.json(projects);
    } catch (error) {
        console.error('❌ Ошибка получения проектов:', error);
        res.status(500).json({ error: error.message, stack: error.stack });
    }
});

app.get('/api/debug/connection', async (req, res) => {
    try {
        console.log('🔍 Проверяем подключение к базе данных');
        const result = await db.query('SELECT 1 as test');
        console.log('✅ Подключение к БД работает');
        res.json({ 
            success: true, 
            message: 'Подключение к базе данных работает',
            test: result[0]
        });
    } catch (error) {
        console.error('❌ Ошибка подключения к БД:', error);
        res.status(500).json({ error: error.message });
    }
});
// Проверка существования таблиц
app.get('/api/debug/tables', async (req, res) => {
    try {
        console.log('🔍 Проверяем существование таблиц');
        const tables = await db.query('SHOW TABLES');
        console.log('📋 Таблицы в базе:', tables);
        res.json(tables);
    } catch (error) {
        console.error('❌ Ошибка получения списка таблиц:', error);
        res.status(500).json({ error: error.message });
    }
});
app.get('/gallery/user/:userId', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'user-projects.html'));
});
app.get('/api/public-projects', async (req, res) => {
    try {
        console.log('🔍 Запрос публичных проектов');
        
        // Сначала проверим есть ли вообще данные в projects
        const countQuery = 'SELECT COUNT(*) as total FROM projects';
        const countResult = await db.query(countQuery);
        console.log('📊 Всего проектов в базе:', countResult[0].total);
        
        // Проверим структуру таблицы projects
        const structureQuery = 'DESCRIBE projects';
        const structure = await db.query(structureQuery);
        console.log('🏗️ Структура таблицы projects:', structure);
        
        // Проверим есть ли публичные проекты
        const publicCountQuery = 'SELECT COUNT(*) as total FROM projects WHERE is_public = 1';
        const publicCountResult = await db.query(publicCountQuery);
        console.log('🌐 Публичных проектов:', publicCountResult[0].total);
        
        // Сначала попробуем простой запрос без JOIN
        const simpleQuery = `
            SELECT * FROM projects 
            WHERE is_public = 1 
            ORDER BY updated_at DESC
        `;
        
        console.log('📝 Выполняем простой запрос:', simpleQuery);
        const simpleProjects = await db.query(simpleQuery);
        console.log('📊 Результат простого запроса:', simpleProjects);
        
        if (simpleProjects.length === 0) {
            console.log('⚠️ Нет публичных проектов');
            return res.json([]);
        }
        
        // Проверим первый проект
        console.log('🔍 Первый проект из простого запроса:', simpleProjects[0]);
        console.log('🔍 user_id в первом проекте:', simpleProjects[0].user_id);
        
        // Если user_id есть, попробуем JOIN
        if (simpleProjects[0].user_id !== undefined && simpleProjects[0].user_id !== null) {
            const joinQuery = `
                SELECT 
                    p.id,
                    p.title,
                    p.description,
                    p.chart_data,
                    p.created_at,
                    p.updated_at,
                    p.is_public,
                    p.user_id,
                    u.username,
                    u.role
                FROM projects p
                INNER JOIN users u ON p.user_id = u.id
                WHERE p.is_public = 1
                ORDER BY p.updated_at DESC
            `;
            
            console.log('📝 Выполняем JOIN запрос:', joinQuery);
            const joinProjects = await db.query(joinQuery);
            console.log('📊 Результат JOIN запроса:', joinProjects);
            
            res.json(joinProjects);
        } else {
            console.log('❌ user_id отсутствует в проектах, возвращаем простой результат');
            // Если user_id нет, попробуем найти пользователей другим способом
            res.json(simpleProjects);
        }
        
    } catch (error) {
        console.error('❌ Ошибка получения публичных проектов:', error);
        res.status(500).json({ 
            error: 'Ошибка сервера',
            details: error.message,
            stack: error.stack 
        });
    }
});
app.get('/api/debug/projects', async (req, res) => {
    try {
        console.log('🔍 Отладка: запрос всех проектов');
        const query = 'SELECT * FROM projects ORDER BY id';
        const projects = await db.query(query);
        console.log('📊 Найдено проектов:', projects.length);
        res.json(projects);
    } catch (error) {
        console.error('❌ Ошибка получения проектов:', error);
        res.status(500).json({ error: error.message });
    }
});

app.get('/api/debug/users', async (req, res) => {
    try {
        console.log('🔍 Отладка: запрос всех пользователей');
        const query = 'SELECT * FROM users ORDER BY id';
        const users = await db.query(query);
        console.log('👥 Найдено пользователей:', users.length);
        res.json(users);
    } catch (error) {
        console.error('❌ Ошибка получения пользователей:', error);
        res.status(500).json({ error: error.message });
    }
});

app.get('/api/debug/table-structure', async (req, res) => {
    try {
        console.log('🔍 Проверяем структуру таблиц');
        
        const projectsStructure = await db.query('DESCRIBE projects');
        const usersStructure = await db.query('DESCRIBE users');
        
        res.json({
            projects: projectsStructure,
            users: usersStructure
        });
    } catch (error) {
        console.error('❌ Ошибка получения структуры:', error);
        res.status(500).json({ error: error.message });
    }
});

app.post('/api/debug/add-user-id-column', async (req, res) => {
    try {
        console.log('🔧 Добавляем колонку user_id в таблицу projects');
        
        // Проверяем существует ли колонка
        const checkQuery = `
            SELECT COUNT(*) as count 
            FROM INFORMATION_SCHEMA.COLUMNS 
            WHERE TABLE_NAME = 'projects' AND COLUMN_NAME = 'user_id'
        `;
        const checkResult = await db.query(checkQuery);
        
        if (checkResult[0].count === 0) {
            // Добавляем колонку
            await db.query('ALTER TABLE projects ADD COLUMN user_id INT');
            console.log('✅ Колонка user_id добавлена');
            
            // Получаем первого пользователя
            const firstUser = await db.query('SELECT id FROM users ORDER BY id LIMIT 1');
            if (firstUser.length > 0) {
                const userId = firstUser[0].id;
                await db.query('UPDATE projects SET user_id = ? WHERE user_id IS NULL', [userId]);
                console.log(`✅ Установлен user_id = ${userId} для всех проектов`);
            }
            
            res.json({ success: true, message: 'Колонка user_id добавлена и заполнена' });
        } else {
            res.json({ success: true, message: 'Колонка user_id уже существует' });
        }
        
    } catch (error) {
        console.error('❌ Ошибка добавления колонки:', error);
        res.status(500).json({ error: error.message });
    }
});

app.post('/api/debug/fix-projects-table', async (req, res) => {
    try {
        console.log('🔧 Исправляем таблицу projects...');
        
        // Проверяем существует ли колонка user_id
        const checkColumnQuery = `
            SELECT COLUMN_NAME 
            FROM INFORMATION_SCHEMA.COLUMNS 
            WHERE TABLE_NAME = 'projects' AND COLUMN_NAME = 'user_id'
        `;
        
        const columnExists = await db.query(checkColumnQuery);
        console.log('🔍 Колонка user_id существует:', columnExists.length > 0);
        
        if (columnExists.length === 0) {
            // Добавляем колонку user_id
            const addColumnQuery = 'ALTER TABLE projects ADD COLUMN user_id INT';
            await db.query(addColumnQuery);
            console.log('✅ Колонка user_id добавлена');
            
            // Создаем связь с таблицей users
            const addForeignKeyQuery = `
                ALTER TABLE projects 
                ADD CONSTRAINT fk_projects_user_id 
                FOREIGN KEY (user_id) REFERENCES users(id)
            `;
            try {
                await db.query(addForeignKeyQuery);
                console.log('✅ Внешний ключ добавлен');
            } catch (fkError) {
                console.log('⚠️ Не удалось добавить внешний ключ:', fkError.message);
            }
        }
        
        // Проверяем есть ли проекты без user_id
        const projectsWithoutUserQuery = 'SELECT * FROM projects WHERE user_id IS NULL';
        const projectsWithoutUser = await db.query(projectsWithoutUserQuery);
        console.log('📊 Проектов без user_id:', projectsWithoutUser.length);
        
        if (projectsWithoutUser.length > 0) {
            // Получаем первого пользователя для назначения
            const firstUserQuery = 'SELECT id FROM users ORDER BY id LIMIT 1';
            const firstUser = await db.query(firstUserQuery);
            
            if (firstUser.length > 0) {
                const userId = firstUser[0].id;
                const updateQuery = 'UPDATE projects SET user_id = ? WHERE user_id IS NULL';
                await db.query(updateQuery, [userId]);
                console.log(`✅ Назначен user_id = ${userId} для ${projectsWithoutUser.length} проектов`);
            }
        }
        
        res.json({ 
            success: true, 
            message: `Структура таблицы исправлена. Обработано проектов: ${projectsWithoutUser.length}` 
        });
        
    } catch (error) {
        console.error('❌ Ошибка исправления таблицы:', error);
        res.status(500).json({ error: error.message });
    }
});

// Получить всех пользователей с их статистикой
app.get('/api/users', async (req, res) => {
    try {
        console.log('📋 Запрос списка пользователей...');
        
        const query = `
            SELECT 
                u.id,
                u.username,
                u.role,
                u.created_at,
                COUNT(p.id) as total_projects,
                COUNT(CASE WHEN p.is_public = 1 THEN 1 END) as public_projects,
                MAX(p.updated_at) as last_activity
            FROM users u
            LEFT JOIN projects p ON u.id = p.user_id
            GROUP BY u.id, u.username, u.role, u.created_at
            ORDER BY total_projects DESC, u.username ASC
        `;
        
        const users = await db.query(query);
        console.log('👥 Найдено пользователей:', users.length);
        
        // Подсчитываем диаграммы для каждого пользователя
        const result = await Promise.all(users.map(async (user) => {
            const projectsQuery = `
                SELECT chart_data 
                FROM projects 
                WHERE user_id = ?
            `;
            const projects = await db.query(projectsQuery, [user.id]);
            
            let totalChartsCount = 0;
            let publicChartsCount = 0;
            
            projects.forEach(project => {
                if (project.chart_data) {
                    try {
                        const chartData = typeof project.chart_data === 'string' 
                            ? JSON.parse(project.chart_data) 
                            : project.chart_data;
                        
                        if (chartData && chartData.charts) {
                            const chartsInProject = Object.keys(chartData.charts).length;
                            totalChartsCount += chartsInProject;
                            
                            // TODO: Добавить подсчет публичных диаграмм если нужно
                            publicChartsCount += chartsInProject;
                        }
                    } catch (e) {
                        console.error('Ошибка парсинга chart_data:', e);
                    }
                }
            });
            
            return {
                id: user.id,
                username: user.username,
                role: user.role || 'user',
                created_at: user.created_at,
                total_projects: parseInt(user.total_projects) || 0,
                public_projects: parseInt(user.public_projects) || 0,
                total_charts: totalChartsCount,
                public_charts: publicChartsCount,
                last_activity: user.last_activity
            };
        }));
        
        res.json(result);
        
    } catch (error) {
        console.error('❌ Ошибка получения пользователей:', error);
        res.status(500).json({ 
            error: 'Ошибка сервера при получении пользователей',
            details: error.message 
        });
    }
});

// Получить проекты конкретного пользователя (с учетом прав доступа)
app.get('/api/users/:userId/projects', async (req, res) => {
    try {
        const userId = parseInt(req.params.userId);
        const currentUserId = req.session?.userId || null;
        const currentUserRole = req.session?.userRole || null;
        
        console.log('📊 Запрос проектов пользователя:', userId);
        console.log('👤 Текущий пользователь:', currentUserId, 'роль:', currentUserRole);
        
        if (!userId || isNaN(userId)) {
            return res.status(400).json({ error: 'Некорректный ID пользователя' });
        }
        
        // Получаем информацию о пользователе
        const userQuery = 'SELECT id, username, role FROM users WHERE id = ?';
        const userResults = await db.query(userQuery, [userId]);
        
        if (userResults.length === 0) {
            return res.status(404).json({ error: 'Пользователь не найден' });
        }
        
        const userInfo = userResults[0];
        
        // Определяем какие проекты показывать
        let projectsQuery;
        let queryParams = [userId];
        
        if (currentUserId === userId || currentUserRole === 'admin') {
            // Показываем все проекты для владельца или админа
            projectsQuery = `
                SELECT id, title, description, chart_data, created_at, updated_at, is_public
                FROM projects 
                WHERE user_id = ?
                ORDER BY updated_at DESC
            `;
        } else {
            // Показываем только публичные проекты для остальных
            projectsQuery = `
                SELECT id, title, description, chart_data, created_at, updated_at, is_public
                FROM projects 
                WHERE user_id = ? AND is_public = 1
                ORDER BY updated_at DESC
            `;
        }
        
        const projects = await db.query(projectsQuery, queryParams);
        console.log('📋 Найдено проектов:', projects.length);
        
        const processedProjects = projects.map(project => ({
            id: project.id,
            title: project.title,
            description: project.description,
            chart_data: typeof project.chart_data === 'string' 
                ? JSON.parse(project.chart_data) 
                : project.chart_data,
            created_at: project.created_at,
            updated_at: project.updated_at,
            is_public: project.is_public,
            can_edit: currentUserId === userId || currentUserRole === 'admin'
        }));
        
        res.json({
            userInfo: {
                id: userInfo.id,
                username: userInfo.username,
                role: userInfo.role || 'user'
            },
            projects: processedProjects,
            viewerRole: currentUserRole,
            canViewAll: currentUserId === userId || currentUserRole === 'admin'
        });
        
    } catch (error) {
        console.error('❌ Ошибка получения проектов пользователя:', error);
        res.status(500).json({ 
            error: 'Ошибка сервера при получении проектов',
            details: error.message 
        });
    }
});

// Роут для страницы пользователя
app.get('/users/:userId', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'user-profile.html'));
});
// Добавьте этот endpoint в app.js
app.get('/api/users', async (req, res) => {
    try {
        console.log('👥 Запрос всех пользователей...');
        
        const query = `
            SELECT 
                u.id,
                u.username,
                u.role,
                u.created_at,
                COUNT(p.id) as total_projects,
                COUNT(CASE WHEN p.is_public = 1 THEN 1 END) as public_projects,
                MAX(p.updated_at) as last_activity
            FROM users u
            LEFT JOIN projects p ON u.id = p.user_id
            GROUP BY u.id, u.username, u.role, u.created_at
            ORDER BY total_projects DESC, u.username ASC
        `;
        
        const users = await db.query(query);
        console.log('👥 Найдено пользователей:', users.length);
        
        // Подсчитываем диаграммы для каждого пользователя
        const result = await Promise.all(users.map(async (user) => {
            const projectsQuery = `
                SELECT chart_data 
                FROM projects 
                WHERE user_id = ?
            `;
            const projects = await db.query(projectsQuery, [user.id]);
            
            let totalChartsCount = 0;
            let publicChartsCount = 0;
            
            projects.forEach(project => {
                if (project.chart_data) {
                    try {
                        const chartData = typeof project.chart_data === 'string' 
                            ? JSON.parse(project.chart_data) 
                            : project.chart_data;
                        
                        if (chartData && chartData.charts) {
                            const chartsInProject = Object.keys(chartData.charts).length;
                            totalChartsCount += chartsInProject;
                            // Для публичных диаграмм нужна дополнительная проверка is_public
                            publicChartsCount += chartsInProject;
                        }
                    } catch (e) {
                        console.error('Ошибка парсинга chart_data:', e);
                    }
                }
            });
            
            return {
                id: user.id,
                username: user.username,
                role: user.role || 'user',
                created_at: user.created_at,
                total_projects: parseInt(user.total_projects) || 0,
                public_projects: parseInt(user.public_projects) || 0,
                total_charts: totalChartsCount,
                public_charts: publicChartsCount,
                last_activity: user.last_activity
            };
        }));
        
        console.log('✅ Пользователи обработаны:', result.length);
        res.json(result);
        
    } catch (error) {
        console.error('❌ Ошибка получения пользователей:', error);
        res.status(500).json({ 
            error: 'Ошибка сервера при получении пользователей',
            details: error.message 
        });
    }
});

// Также добавьте endpoint для проектов пользователя
app.get('/api/users/:userId/projects', async (req, res) => {
    try {
        const userId = parseInt(req.params.userId);
        const currentUserId = req.session?.userId || null;
        const currentUserRole = req.session?.userRole || null;
        
        console.log('📊 Запрос проектов пользователя:', userId);
        console.log('👤 Текущий пользователь:', currentUserId, 'роль:', currentUserRole);
        
        if (!userId || isNaN(userId)) {
            return res.status(400).json({ error: 'Некорректный ID пользователя' });
        }
        
        // Получаем информацию о пользователе
        const userQuery = 'SELECT id, username, role FROM users WHERE id = ?';
        const userResults = await db.query(userQuery, [userId]);
        
        if (userResults.length === 0) {
            return res.status(404).json({ error: 'Пользователь не найден' });
        }
        
        const userInfo = userResults[0];
        
        // Определяем какие проекты показывать
        let projectsQuery;
        let queryParams = [userId];
        
        if (currentUserId === userId || currentUserRole === 'admin') {
            // Показываем все проекты для владельца или админа
            projectsQuery = `
                SELECT id, title, description, chart_data, created_at, updated_at, is_public
                FROM projects 
                WHERE user_id = ?
                ORDER BY updated_at DESC
            `;
        } else {
            // Показываем только публичные проекты для остальных
            projectsQuery = `
                SELECT id, title, description, chart_data, created_at, updated_at, is_public
                FROM projects 
                WHERE user_id = ? AND is_public = 1
                ORDER BY updated_at DESC
            `;
        }
        
        const projects = await db.query(projectsQuery, queryParams);
        console.log('📋 Найдено проектов:', projects.length);
        
        const processedProjects = projects.map(project => ({
            id: project.id,
            title: project.title,
            description: project.description,
            chart_data: typeof project.chart_data === 'string' 
                ? JSON.parse(project.chart_data) 
                : project.chart_data,
            created_at: project.created_at,
            updated_at: project.updated_at,
            is_public: project.is_public,
            can_edit: currentUserId === userId || currentUserRole === 'admin'
        }));
        
        res.json({
            userInfo: {
                id: userInfo.id,
                username: userInfo.username,
                role: userInfo.role || 'user'
            },
            projects: processedProjects,
            viewerRole: currentUserRole,
            canViewAll: currentUserId === userId || currentUserRole === 'admin'
        });
        
    } catch (error) {
        console.error('❌ Ошибка получения проектов пользователя:', error);
        res.status(500).json({ 
            error: 'Ошибка сервера при получении проектов',
            details: error.message 
        });
    }
});

// Роут для страницы пользователя
app.get('/users/:userId', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'user-profile.html'));
});

// Роут для страницы проектов пользователя
app.get('/gallery/user/:userId', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'user-projects.html'));
});

// Улучшенный endpoint для получения пользователей с подсчетом диаграмм
app.get('/api/users-with-public-projects', async (req, res) => {
    try {
        const query = `
            SELECT 
                u.id as user_id,
                u.username,
                u.role,
                COUNT(p.id) as public_projects_count,
                MAX(p.updated_at) as last_activity
            FROM users u
            INNER JOIN projects p ON u.id = p.user_id AND p.is_public = 1
            GROUP BY u.id, u.username, u.role
            ORDER BY public_projects_count DESC, u.username ASC
        `;
        
        const users = await db.query(query);
        
        // Подсчитываем общее количество диаграмм для каждого пользователя
        const result = await Promise.all(users.map(async (user) => {
            const projectsQuery = `
                SELECT chart_data 
                FROM projects 
                WHERE user_id = ? AND is_public = 1
            `;
            const projects = await db.query(projectsQuery, [user.user_id]);
            
            let totalChartsCount = 0;
            projects.forEach(project => {
                if (project.chart_data) {
                    try {
                        const chartData = typeof project.chart_data === 'string' 
                            ? JSON.parse(project.chart_data) 
                            : project.chart_data;
                        
                        if (chartData && chartData.charts) {
                            totalChartsCount += Object.keys(chartData.charts).length;
                        }
                    } catch (e) {
                        console.error('Ошибка парсинга chart_data:', e);
                    }
                }
            });
            
            return {
                user_id: user.user_id,
                username: user.username,
                role: user.role || 'user',
                public_projects_count: parseInt(user.public_projects_count) || 0,
                total_charts_count: totalChartsCount,
                last_activity: user.last_activity
            };
        }));
        
        res.json(result);
        
    } catch (error) {
        console.error('Ошибка получения пользователей:', error);
        res.status(500).json({ 
            error: 'Ошибка сервера при получении пользователей' 
        });
    }
});
app.get('/api/users-with-public-projects', async (req, res) => {
    try {
        console.log('Запрос пользователей с публичными проектами');
        
        const query = `
            SELECT 
                u.id as user_id,
                u.username,
                u.role,
                COUNT(p.id) as public_projects_count,
                MAX(p.updated_at) as last_activity
            FROM users u
            INNER JOIN projects p ON u.id = p.user_id AND p.is_public = 1
            GROUP BY u.id, u.username, u.role
            ORDER BY public_projects_count DESC, u.username ASC
        `;
        
        const users = await db.query(query);
        console.log('Найдено пользователей:', users.length);
        
        // Подсчитываем общее количество диаграмм для каждого пользователя
        const result = await Promise.all(users.map(async (user) => {
            const projectsQuery = `
                SELECT chart_data 
                FROM projects 
                WHERE user_id = ? AND is_public = 1
            `;
            const projects = await db.query(projectsQuery, [user.user_id]);
            
            let totalChartsCount = 0;
            projects.forEach(project => {
                if (project.chart_data) {
                    try {
                        const chartData = typeof project.chart_data === 'string' 
                            ? JSON.parse(project.chart_data) 
                            : project.chart_data;
                        
                        if (chartData && chartData.charts) {
                            totalChartsCount += Object.keys(chartData.charts).length;
                        }
                    } catch (e) {
                        console.error('Ошибка парсинга chart_data:', e);
                    }
                }
            });
            
            return {
                user_id: user.user_id,
                username: user.username,
                role: user.role || 'user',
                public_projects_count: parseInt(user.public_projects_count) || 0,
                total_charts_count: totalChartsCount,
                last_activity: user.last_activity
            };
        }));
        
        console.log('Результат:', result);
        res.json(result);
        
    } catch (error) {
        console.error('Ошибка получения пользователей:', error);
        res.status(500).json({ 
            error: 'Ошибка сервера при получении пользователей',
            details: error.message 
        });
    }
});
app.get('/logout', (req, res) => {
    res.redirect('/login');
});
app.get('/logout', (req, res) => {
    // Если используете сессии
    if (req.session) {
        req.session.destroy((err) => {
            if (err) {
                console.error('Ошибка при удалении сессии:', err);
                return res.status(500).json({ error: 'Ошибка выхода из системы' });
            }
            
            // Очищаем cookie
            res.clearCookie('connect.sid'); // Замените на имя вашего session cookie
            
            // Перенаправляем на страницу входа
            res.redirect('/login');
        });
    } 
    // Если используете JWT токены
    else {
        // Очищаем cookie с токеном
        res.clearCookie('token'); // Замените на имя вашего cookie с токеном
        res.clearCookie('auth_token');
        
        // Перенаправляем на страницу входа
        res.redirect('/login');
    }
});
// Отладочные endpoints - добавьте ПЕРЕД app.use(express.static('public'))
app.get('/api/debug/users', async (req, res) => {
    try {
        console.log('🔍 Отладка: запрос всех пользователей');
        const query = 'SELECT * FROM users ORDER BY id';
        const users = await db.query(query);
        console.log('👥 Найдено пользователей:', users.length);
        res.json(users);
    } catch (error) {
        console.error('❌ Ошибка получения пользователей:', error);
        res.status(500).json({ error: error.message });
    }
});

app.get('/api/debug/projects', async (req, res) => {
    try {
        console.log('🔍 Отладка: запрос всех проектов');
        const query = 'SELECT * FROM projects ORDER BY id';
        const projects = await db.query(query);
        console.log('📊 Найдено проектов:', projects.length);
        res.json(projects);
    } catch (error) {
        console.error('❌ Ошибка получения проектов:', error);
        res.status(500).json({ error: error.message });
    }
});

app.get('/api/debug/connection', async (req, res) => {
    try {
        const result = await db.query('SELECT 1 as test');
        res.json({ success: true, test: result[0] });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.get('/api/debug/tables', async (req, res) => {
    try {
        const tables = await db.query('SHOW TABLES');
        res.json(tables);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});
app.post('/api/login', async (req, res) => {
    try {
        const { email, password } = req.body;
        
        console.log('🔐 Попытка входа:');
        console.log('  Email:', email);
        console.log('  Password:', password ? '***скрыт***' : 'отсутствует');
        
        // Валидация входных данных
        if (!email || !password) {
            console.log('❌ Отсутствует email или пароль');
            return res.status(400).json({ 
                success: false, 
                error: 'Email и пароль обязательны' 
            });
        }
        
        // Сначала проверим структуру таблицы
        console.log('🔍 Проверяем структуру таблицы users...');
        const structureQuery = 'DESCRIBE users';
        const structure = await db.query(structureQuery);
        console.log('📋 Структура таблицы users:', structure);
        
        // Проверим всех пользователей в базе
        console.log('👥 Все пользователи в базе:');
        const allUsersQuery = 'SELECT id, username, email FROM users';
        const allUsers = await db.query(allUsersQuery);
        console.log('👥 Найдено пользователей:', allUsers.length);
        allUsers.forEach(user => {
            console.log(`  - ID: ${user.id}, Username: ${user.username}, Email: ${user.email}`);
        });
        
        // Попробуем найти пользователя по email
        let user = null;
        
        // Проверяем есть ли поле email
        const hasEmailField = structure.some(field => field.Field === 'email');
        
        if (hasEmailField) {
            console.log('✅ Поле email найдено, ищем по email...');
            const emailQuery = 'SELECT * FROM users WHERE email = ?';
            const emailUsers = await db.query(emailQuery, [email.toLowerCase().trim()]);
            console.log('📧 Поиск по email результат:', emailUsers.length);
            if (emailUsers.length > 0) {
                user = emailUsers[0];
            }
        } else {
            console.log('⚠️ Поле email НЕ найдено, ищем по username...');
            // Если нет поля email, попробуем искать по username
            const usernameQuery = 'SELECT * FROM users WHERE username = ?';
            const usernameUsers = await db.query(usernameQuery, [email]); // используем email как username
            console.log('👤 Поиск по username результат:', usernameUsers.length);
            if (usernameUsers.length > 0) {
                user = usernameUsers[0];
            }
        }
        
        if (!user) {
            console.log('❌ Пользователь не найден для:', email);
            return res.status(401).json({ 
                success: false, 
                error: 'Пользователь не найден' 
            });
        }
        
        console.log('👤 Найден пользователь:', {
            id: user.id,
            username: user.username,
            email: user.email,
            role: user.role,
            password_length: user.password ? user.password.length : 0,
            password_starts_with: user.password ? user.password.substring(0, 5) + '...' : 'нет'
        });
        
        // Проверка пароля - попробуем разные варианты
        let passwordValid = false;
        
        // Сначала простое сравнение
        if (password === user.password) {
            console.log('✅ Пароль совпал (простое сравнение)');
            passwordValid = true;
        } else {
            console.log('❌ Пароль НЕ совпал (простое сравнение)');
            console.log('  Введенный пароль:', password);
            console.log('  Пароль в базе:', user.password);
            
            // Попробуем bcrypt (если установлен)
            try {
                const bcrypt = require('bcrypt');
                passwordValid = await bcrypt.compare(password, user.password);
                console.log('🔐 Результат bcrypt.compare:', passwordValid);
            } catch (bcryptError) {
                console.log('⚠️ bcrypt не работает:', bcryptError.message);
            }
        }
        
        if (!passwordValid) {
            console.log('❌ Пароль неверный');
            return res.status(401).json({ 
                success: false, 
                error: 'Неверный пароль' 
            });
        }
        
        // Создаем сессию
        req.session.userId = user.id;
        req.session.username = user.username;
        req.session.userRole = user.role || 'user';
        req.session.userEmail = user.email || email;
        
        console.log('✅ Успешный вход для пользователя:', user.username);
        
        // Возвращаем успешный ответ
        res.json({
            success: true,
            message: 'Вход выполнен успешно',
            user: {
                id: user.id,
                username: user.username,
                email: user.email || email,
                role: user.role || 'user'
            }
        });
        
    } catch (error) {
        console.error('❌ Ошибка при входе:', error);
        res.status(500).json({ 
            success: false, 
            error: 'Внутренняя ошибка сервера: ' + error.message 
        });
    }
});
app.patch('/api/projects/:id/status', authenticateToken, async (req, res) => {
    try {
        const projectId = req.params.id;
        const { isPublic } = req.body;
        const userId = req.user.id;
        
        // Проверяем, что проект принадлежит пользователю
        const checkQuery = 'SELECT user_id FROM projects WHERE id = ?';
        const [project] = await db.execute(checkQuery, [projectId]);
        
        if (project.length === 0) {
            return res.status(404).json({ 
                success: false, 
                error: 'Проект не найден' 
            });
        }
        
        if (project[0].user_id !== userId) {
            return res.status(403).json({ 
                success: false, 
                error: 'Нет прав для изменения этого проекта' 
            });
        }
        
        // Обновляем статус
        const updateQuery = 'UPDATE projects SET is_public = ?, updated_at = NOW() WHERE id = ?';
        await db.execute(updateQuery, [isPublic ? 1 : 0, projectId]);
        
        res.json({ 
            success: true, 
            message: 'Статус проекта успешно изменен' 
        });
        
    } catch (error) {
        console.error('Ошибка изменения статуса проекта:', error);
        res.status(500).json({ 
            success: false, 
            error: 'Внутренняя ошибка сервера' 
        });
    }
});
app.post('/api/register', async (req, res) => {
    try {
        const { username, email, password } = req.body;
        
        // Хешируем пароль
        const bcrypt = require('bcrypt');
        const hashedPassword = await bcrypt.hash(password, 10);
        
        // Сохраняем в базу
        const query = 'INSERT INTO users (username, email, password, role) VALUES (?, ?, ?, ?)';
        await db.query(query, [username, email.toLowerCase(), hashedPassword, 'user']);
        
        res.json({ success: true, message: 'Пользователь создан' });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});
app.get('/api/user', requireAuth, (req, res) => {
    res.json({
        id: req.session.userId,
        username: req.session.username,
        email: req.session.userEmail,
        role: req.session.userRole
    });
});

app.use(express.static('public'));
// Альтернативный вариант - POST запрос для выхода
app.post('/api/logout', (req, res) => {
    req.session.destroy((err) => {
        if (err) {
            return res.status(500).json({ success: false, error: 'Ошибка выхода' });
        }
        res.clearCookie('connect.sid'); // Имя cookie сессии
        res.json({ success: true, message: 'Выход выполнен' });
    });
});
