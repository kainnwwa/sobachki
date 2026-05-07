let currentUser = null;  // текущий игрок
let gameActive = false;  // активна ли игра
let health = 100;
let score = 0;
let currentDifficulty = 'medium';
let spawnInterval = null; // интервал спавна целей
let currentTargets = []; // массив активных целей

const settings = {
    easy: { lifetime: 4000, spawnDelay: 1200, maxTargets: 3, damage: 10, fakeChance: 0.2, name: 'легко' },
    medium: { lifetime: 2500, spawnDelay: 800, maxTargets: 4, damage: 15, fakeChance: 0.3, name: 'средне' },
    hard: { lifetime: 1500, spawnDelay: 500, maxTargets: 5, damage: 20, fakeChance: 0.4, name: 'сложно' }  // тут у меня настройка сложностей происходит 
};

function initStorage() { // данная функция создает хранилище 
    if (!localStorage.getItem('reflex_users')) { // проверяем есть ли список пользователей 
        localStorage.setItem('reflex_users', JSON.stringify([])); // тут создается пустой список пользователей и превращаем его в текст для локал сторэйджджж
    }
    if (!localStorage.getItem('reflex_leaderboard')) { // тут проверяем есть ли рекорд 
        localStorage.setItem('reflex_leaderboard', JSON.stringify([])); // также создаем список рекордов 
    }
}

function login(username) { // ну тут ввод имени
    if (!username || username.trim() === '') {
        alert('напиши имя!');
        return; // тут проверка ввел ли пользователь имя 
    }
    username = username.trim();  // trim() удаляет пробелы в начале и конце строки
    let users = JSON.parse(localStorage.getItem('reflex_users')); //  Достаём список пользователей из памяти
    if (!users.includes(username)) { // Добавляем новое имя, если его ещё нет
        users.push(username);
        localStorage.setItem('reflex_users', JSON.stringify(users));
    }
    currentUser = username; // Сохраняем имя в глобальную переменную currentUser
    document.getElementById('authScreen').style.display = 'none'; // Прячем экран авторизации
    document.getElementById('gameScreen').style.display = 'block'; // Показываем игровой экран
    document.getElementById('currentPlayer').textContent = currentUser; // Отображаем имя игрока в игре
    updateLeaderboard(); // обновляем 
}

function logout() { //выходит из игры и возвращает игрока на экран авторизации 
    stopGame();
    currentUser = null;
    document.getElementById('authScreen').style.display = 'block';
    document.getElementById('gameScreen').style.display = 'none';
    document.getElementById('playerName').value = '';
}



// Далее функция сохраняет результат игры в таблицу рекордов, обновляет рекорд игрока, 
// если он побил свой прошлый результат, и оставляет только топ-10 лучших игроков.
function saveScore() {
    if (!currentUser) return; // Проверка, есть ли игрок в игре
    let board = JSON.parse(localStorage.getItem('reflex_leaderboard')); // Загружаем таблицу рекордов из памяти
    let existing = board.find(e => e.name === currentUser); // Ищем рекорд текущего игрока
    if (existing) {
        if (score > existing.score) existing.score = score;  // Обновляем рекорд, если текущий результат больше
    } else {
        board.push({ name: currentUser, score: score }); // если игрока нет с таблице добавляем 
    }
    board.sort((a, b) => b.score - a.score); // сортируем по убыванию 
    if (board.length > 10) board = board.slice(0, 10); // оставляем ток топ 10 
    localStorage.setItem('reflex_leaderboard', JSON.stringify(board));
    updateLeaderboard(); // сохранили обновили 
}

function updateLeaderboard() {
    let board = JSON.parse(localStorage.getItem('reflex_leaderboard'));
    let list = document.getElementById('leaderboardList');
    if (!list) return; // защита от ошибки 
    if (board.length === 0) { // проверяем есть ли вообще рекорды 
        list.innerHTML = '<li>нет рекордов</li>';
        return; // выход из функции 
    }
    list.innerHTML = board.map((e, i) => { // формируем список рекодрдов 
        let medal = i === 0 ? 'топ1 ' : i === 1 ? 'золотая середина' : i === 2 ? 'тормоз ' : ''; // тут присваиваем медали 
        return `<li>${medal}${e.name} — ${e.score} очков</li>`; // формируем пункт списка 
    }).join(''); // собираем все строки вместе 
}

function getSet() {
    return settings[currentDifficulty]; 
}

function removeTarget(target) { // удаляет цель с арены 
    if (target.removed) return; // проверка не удалена ли еще цель 
    target.removed = true; // помечаем цель как удаленную 
    if (target.shrinkTimer) clearInterval(target.shrinkTimer); // убираем анимацию сжатия 
    let idx = currentTargets.indexOf(target); // находим индекс цели в массиве 
    if (idx > -1) currentTargets.splice(idx, 1); // удаляем цель из массива 
    if (target.parentNode) target.remove(); // удаляем цель из страницы 
}

function showFloat(text, target, isGood) { // показывает всплывающий текст над целью 
    let div = document.createElement('div');
    div.textContent = text;
    div.style.position = 'absolute';
    div.style.left = target.offsetLeft + 20 + 'px';
    div.style.top = target.offsetTop + 'px';
    div.style.color = isGood ? '#ff69b4' : '#ff1493';
    div.style.fontWeight = 'bold';
    div.style.fontSize = '20px';
    div.style.pointerEvents = 'none';
    div.style.textShadow = '0 0 3px white';
    document.getElementById('arena').appendChild(div);
    setTimeout(() => { if(div.parentNode) div.remove(); }, 500);
}

function updateUI() { // обновляет цифры на экране — показывает текущее здоровье и очки игрока.
    document.getElementById('health').textContent = health;
    document.getElementById('score').textContent = score;
}

function createTarget(isFake = false) { // создает новую цель 
    let arena = document.getElementById('arena');
    let target = document.createElement('div');
    target.className = 'target';
    if (isFake) target.classList.add('fake'); // создаем как бы фэйк цель 
    
    let arenaRect = arena.getBoundingClientRect(); // тут происходит определение местоположения фейковой цели 
    let maxX = Math.max(150, arenaRect.width - 100); // тут определяются максимальные координаты 
    let maxY = Math.max(150, arenaRect.height - 100);
    target.style.position = 'absolute';
    target.style.left = (20 + Math.random() * maxX) + 'px';
    target.style.top = (20 + Math.random() * maxY) + 'px';
    
    let startSize = 85;
    target.style.width = startSize + 'px';
    target.style.height = startSize + 'px';
    
    target.addEventListener('click', (e) => {  // тут создается обработчик клика по цели
        e.stopPropagation(); //  останавливаем всплытие события, чтобы клик по цели не вызвал другие обработчики
        if (!gameActive) return; // проверка активна ли игра
        let isFakeTarget = target.classList.contains('fake'); // определяем фальшивая ли цель
        let reaction = Date.now() - parseInt(target.dataset.spawnTime);  // самое важное - вычисляем время реакции 
        if (isFakeTarget) {
            health -= 15;
            updateUI();
            showFloat('-15 ай больно', target, false);
            if (health <= 0) gameOver();
        } else {
            let points = Math.max(5, Math.floor(800 / reaction)); // вычисляем очки за скорость реакции 
            score += points;
            updateUI();
            document.getElementById('lastReaction').textContent = reaction;// показываем скорость реакции
            showFloat('+' + points, target, true);
        }
        removeTarget(target);
    });
    
    target.dataset.spawnTime = Date.now(); // анимация сжатия цели
    let set = getSet(); // сохраняем время появления цели
    let currentPercent = 100; // получаем настройки сложности
    let stepTime = set.lifetime / 30; // начальный процент размера
    let shrinkStep = 100 / 30; //  время одного шага анимации
    
    target.shrinkTimer = setInterval(() => { // запускаем интервал анимации
        if (!gameActive || !target.parentNode) {
            clearInterval(target.shrinkTimer);
            return;
        }
        currentPercent -= shrinkStep;
        if (currentPercent <= 0) {
            clearInterval(target.shrinkTimer);
            if (target.parentNode && !target.removed) {
                if (!target.classList.contains('fake')) {
                    health -= set.damage;
                    updateUI();
                    showFloat('-' + set.damage, target, false);
                    if (health <= 0) gameOver();
                }
                removeTarget(target);
            }
        } else {
            let newSize = (startSize * currentPercent) / 100;
            target.style.width = newSize + 'px';
            target.style.height = newSize + 'px';
        }
    }, stepTime);
    
    arena.appendChild(target);
    currentTargets.push(target); // сохраняем цель в массив активных целей
}

function clearAllTargets() {
    for (let t of currentTargets) {           // перебираем все цели
        if (t.shrinkTimer) clearInterval(t.shrinkTimer); // останавливаем анимацию каждой
        if (t.parentNode) t.remove();         // удаляем со страницы
    }
    currentTargets = [];                      // очищаем массив целей
}


function startSpawning() { // Запустить появление новых целей (интервал)
    if (spawnInterval) clearInterval(spawnInterval); // если уже есть интервал - убиваем старый
    let set = getSet();                              
    spawnInterval = setInterval(() => {               // запускаем новый интервал
        if (!gameActive) return;                    
        if (currentTargets.length >= set.maxTargets) return; // слишком много целей - не создаём новую
        let isFake = Math.random() < set.fakeChance;  // решаем, будет ли цель фальшивой 
        createTarget(isFake);                         
    }, set.spawnDelay);                             
}

function stopSpawning() {
    if (spawnInterval) {              // если интервал существует
        clearInterval(spawnInterval); // останавливаем его
        spawnInterval = null;         
    }
}

function startGame() {
    if (gameActive) stopGame();       // если игра уже идёт - сначала останавливаем
    gameActive = true;                
    health = 100;                     
    score = 0;                        
    updateUI();                       
    document.getElementById('lastReaction').textContent = '-'; 
    clearAllTargets();                
    
    let arena = document.getElementById('arena'); // находим арену
    arena.innerHTML = '';             // очищаем арену от сообщений
    arena.style.position = 'relative'; // включаем относительное позиционирование
    arena.style.minHeight = '400px';  // задаём минимальную высоту
    
    startSpawning();                  // запускаем появление целей
    
    setTimeout(() => {
        if (gameActive) {                         
            let set = getSet();                  
            createTarget(Math.random() < set.fakeChance); // создаём цель (рандом - фейк или нет)
        }
    }, 200);
}

function stopGame() {
    gameActive = false;               
    stopSpawning();                   
    clearAllTargets();                
    let arena = document.getElementById('arena');
    arena.innerHTML = '<div class="start-message">игра остановлена. нажми СТАРТ</div>'; 
}

function gameOver() {
    gameActive = false;               
    stopSpawning();                   
    clearAllTargets();                
    saveScore();                      
    
    let arena = document.getElementById('arena');
    arena.innerHTML = `<div class="start-message"> ИГРА ОКОНЧЕНА <br>твои очки: ${score}<br>нажми СТАРТ</div>`;
    alert(`Игра окончена!\nОчки: ${score}`);
}


function setDifficulty(level) {
    currentDifficulty = level;        // запоминаем выбранную сложность
    document.querySelectorAll('.diff-btn').forEach(btn => { // Обновляем активную кнопку (подсветка)
        if (btn.dataset.diff === level) {
            btn.classList.add('active');   // делаем активной
        } else {
            btn.classList.remove('active'); // убираем активность с остальных
        }
    });
    
    if (gameActive) startGame();
}

document.addEventListener('DOMContentLoaded', () => { // Когда вся страница загрузилась - настраиваем игру
    initStorage();                    // создаём хранилище в localStorage (если его нет)
    document.getElementById('enterBtn').onclick = () => login(document.getElementById('playerName').value); // Кнопка "Войти"
    
    document.getElementById('playerName').onkeypress = (e) => { // Нажатие Enter в поле ввода имени
        if(e.key === 'Enter') login(e.target.value); 
    };
    
    document.getElementById('startBtn').onclick = startGame;
    
    document.getElementById('logoutBtn').onclick = logout;
    
    document.querySelectorAll('.diff-btn').forEach(btn => {
        btn.onclick = () => setDifficulty(btn.dataset.diff);
    });
    
    setDifficulty('medium');
});