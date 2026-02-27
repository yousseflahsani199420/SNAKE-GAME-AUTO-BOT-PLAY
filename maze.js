// ==========================================
// TIKTOK LIVE SNAKE GAME - WINS/LOSSES ONLY
// Multiple apples per gift, no score, just win/loss counter
// ==========================================

const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

// Grid settings
const CELL_SIZE = 20;
const COLS = canvas.width / CELL_SIZE;
const ROWS = canvas.height / CELL_SIZE;

// Game state
let snake = [];
let direction = { x: 0, y: -1 };
let nextDirection = { x: 0, y: -1 };
let apples = []; // MULTIPLE APPLES
let wins = 0;
let losses = 0;
let gameOver = false;
let ws = null;
let autoPlay = true;
let moveInterval = 120;
let lastMoveTime = 0;

// ==========================================
// GLOBAL GIFT HANDLER
// ==========================================

function handleGiftMessage(data) {
    console.log('Gift received:', data);
    
    if (data.type === 'gift') {
        const action = data.action;
        showGiftNotification(data.giftName, data.user);
        
        // Determine how many apples to spawn based on gift
        let appleCount = 1;
        
        if (action.type === 'fruit') {
            appleCount = action.count || 1;
        } else if (action.type === 'spawn_fruits') {
            appleCount = action.count || 10;
        } else if (action.type === 'infinite_fruits') {
            appleCount = 15;
        } else if (action.count) {
            appleCount = action.count;
        }
        
        // Spawn multiple apples in different places
        for (let i = 0; i < appleCount; i++) {
            setTimeout(() => spawnApple(), i * 50); // Small delay between spawns
        }
        
        // Reset game on mirror gift
        if (action.type === 'reset') {
            initGame();
        }
    }
}

window.handleGiftMessage = handleGiftMessage;

// ==========================================
// WEBSOCKET
// ==========================================

function connectWebSocket() {
    ws = new WebSocket('ws://localhost:8080');
    
    ws.onopen = () => updateConnectionStatus(true);
    
    ws.onmessage = (event) => {
        handleGiftMessage(JSON.parse(event.data));
    };
    
    ws.onclose = () => {
        updateConnectionStatus(false);
        setTimeout(connectWebSocket, 3000);
    };
}

function showGiftNotification(giftName, user) {
    const container = document.getElementById('gift-notifications');
    const notif = document.createElement('div');
    notif.className = 'gift-notification';
    notif.innerHTML = `🎁 <b>${user}</b> sent ${giftName}!`;
    container.appendChild(notif);
    setTimeout(() => notif.remove(), 3000);
}

function updateConnectionStatus(connected) {
    const statusEl = document.getElementById('connection-status');
    statusEl.className = connected ? 'connected' : 'disconnected';
    statusEl.textContent = connected ? '● LIVE' : '○ OFFLINE';
}

// ==========================================
// GAME FUNCTIONS
// ==========================================

function initGame() {
    const startX = Math.floor(COLS / 2);
    const startY = Math.floor(ROWS / 2);
    
    snake = [
        { x: startX, y: startY },
        { x: startX, y: startY + 1 },
        { x: startX, y: startY + 2 }
    ];
    
    direction = { x: 0, y: -1 };
    nextDirection = { x: 0, y: -1 };
    apples = []; // Clear apples
    gameOver = false;
    
    document.getElementById('game-over').style.display = 'none';
    updateUI();
    
    lastMoveTime = Date.now();
    requestAnimationFrame(gameLoop);
}

function spawnApple() {
    let attempts = 0;
    let pos;
    
    do {
        pos = {
            x: Math.floor(Math.random() * (COLS - 2)) + 1,
            y: Math.floor(Math.random() * (ROWS - 2)) + 1
        };
        attempts++;
    } while ((isSnakeAt(pos.x, pos.y) || isAppleAt(pos.x, pos.y)) && attempts < 100);
    
    if (attempts < 100) {
        apples.push(pos);
    }
}

function isSnakeAt(x, y) {
    return snake.some(segment => segment.x === x && segment.y === y);
}

function isAppleAt(x, y) {
    return apples.some(apple => apple.x === x && apple.y === y);
}

// ==========================================
// SMART AI
// ==========================================

function botAI() {
    if (!autoPlay || gameOver) return;
    if (apples.length === 0) return;
    
    const head = snake[0];
    
    // Find nearest apple
    let nearestApple = null;
    let minAppleDist = Infinity;
    
    apples.forEach(apple => {
        const dist = Math.abs(apple.x - head.x) + Math.abs(apple.y - head.y);
        if (dist < minAppleDist) {
            minAppleDist = dist;
            nearestApple = apple;
        }
    });
    
    if (!nearestApple) return;
    
    const directions = [
        { x: 0, y: -1 },
        { x: 0, y: 1 },
        { x: -1, y: 0 },
        { x: 1, y: 0 }
    ];
    
    // Filter valid directions
    let possibleDirs = directions.filter(dir => {
        if (dir.x === -direction.x && dir.y === -direction.y) return false;
        
        const nx = head.x + dir.x;
        const ny = head.y + dir.y;
        
        if (nx < 0 || nx >= COLS || ny < 0 || ny >= ROWS) return false;
        
        for (let i = 0; i < snake.length - 1; i++) {
            if (snake[i].x === nx && snake[i].y === ny) return false;
        }
        
        return true;
    });
    
    if (possibleDirs.length === 0) return;
    
    // Find direction closest to nearest apple
    let bestDir = possibleDirs[0];
    let bestScore = Infinity;
    
    possibleDirs.forEach(dir => {
        const nx = head.x + dir.x;
        const ny = head.y + dir.y;
        const dist = Math.abs(nearestApple.x - nx) + Math.abs(nearestApple.y - ny);
        
        let score = dist;
        if (dir.x === direction.x && dir.y === direction.y) score -= 0.5;
        
        if (score < bestScore) {
            bestScore = score;
            bestDir = dir;
        }
    });
    
    nextDirection = bestDir;
}

function gameStep() {
    if (gameOver) return;
    
    direction = nextDirection;
    
    const head = snake[0];
    const newHead = {
        x: head.x + direction.x,
        y: head.y + direction.y
    };
    
    // Check wall
    if (newHead.x < 0 || newHead.x >= COLS || newHead.y < 0 || newHead.y >= ROWS) {
        losses++; // +1 LOSS
        updateUI();
        endGame();
        return;
    }
    
    // Check self
    for (let i = 0; i < snake.length; i++) {
        if (snake[i].x === newHead.x && snake[i].y === newHead.y) {
            losses++; // +1 LOSS
            updateUI();
            endGame();
            return;
        }
    }
    
    // Move
    snake.unshift(newHead);
    
    // Check if ate any apple
    let ate = false;
    for (let i = apples.length - 1; i >= 0; i--) {
        if (apples[i].x === newHead.x && apples[i].y === newHead.y) {
            apples.splice(i, 1); // Remove eaten apple
            ate = true;
            wins++; // +1 WIN
            updateUI();
            break;
        }
    }
    
    if (!ate) {
        snake.pop(); // Remove tail if didn't eat
    }
}

function endGame() {
    gameOver = true;
    document.getElementById('game-over').innerHTML = `GAME OVER<br><span>Losses: ${losses}</span>`;
    document.getElementById('game-over').style.display = 'block';
}

function updateUI() {
    document.getElementById('wins').textContent = wins;
    document.getElementById('losses').textContent = losses;
}

function gameLoop() {
    if (gameOver) return;
    
    const now = Date.now();
    if (now - lastMoveTime >= moveInterval) {
        botAI();
        gameStep();
        lastMoveTime = now;
    }
    
    draw();
    requestAnimationFrame(gameLoop);
}

// ==========================================
// DRAW
// ==========================================

function draw() {
    // Clear
    ctx.fillStyle = '#0d0d0d';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    
    // Grid
    ctx.strokeStyle = 'rgba(0, 255, 0, 0.03)';
    for (let x = 0; x <= canvas.width; x += CELL_SIZE) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, canvas.height);
        ctx.stroke();
    }
    for (let y = 0; y <= canvas.height; y += CELL_SIZE) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(canvas.width, y);
        ctx.stroke();
    }
    
    // Draw ALL apples
    apples.forEach(apple => {
        const x = apple.x * CELL_SIZE;
        const y = apple.y * CELL_SIZE;
        const cx = x + CELL_SIZE / 2;
        const cy = y + CELL_SIZE / 2;
        
        // Glow
        const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, 15);
        g.addColorStop(0, 'rgba(255, 0, 0, 0.4)');
        g.addColorStop(1, 'rgba(255, 0, 0, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(cx, cy, 15, 0, Math.PI * 2);
        ctx.fill();
        
        // Apple
        ctx.fillStyle = '#ff0000';
        ctx.beginPath();
        ctx.arc(cx, cy, 8, 0, Math.PI * 2);
        ctx.fill();
        
        // Shine
        ctx.fillStyle = 'rgba(255, 255, 255, 0.3)';
        ctx.beginPath();
        ctx.arc(cx - 3, cy - 3, 3, 0, Math.PI * 2);
        ctx.fill();
        
        // Stem
        ctx.strokeStyle = '#0f0';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(cx, cy - 8);
        ctx.lineTo(cx + 2, cy - 12);
        ctx.stroke();
    });
    
    // Draw snake
    snake.forEach((seg, i) => {
        const x = seg.x * CELL_SIZE;
        const y = seg.y * CELL_SIZE;
        const isHead = i === 0;
        
        const green = Math.max(100, 255 - i * 5);
        ctx.fillStyle = isHead ? '#0f0' : `rgb(0, ${green}, 0)`;
        
        if (isHead) {
            ctx.shadowBlur = 10;
            ctx.shadowColor = '#0f0';
        } else {
            ctx.shadowBlur = 0;
        }
        
        roundRect(ctx, x + 1, y + 1, CELL_SIZE - 2, CELL_SIZE - 2, 4);
        ctx.fill();
        
        // Eyes
        if (isHead) {
            ctx.fillStyle = '#000';
            let ex1, ey1, ex2, ey2;
            
            if (direction.x === 0 && direction.y === -1) {
                ex1 = x + 5; ey1 = y + 5;
                ex2 = x + CELL_SIZE - 8; ey2 = y + 5;
            } else if (direction.x === 0 && direction.y === 1) {
                ex1 = x + 5; ey1 = y + CELL_SIZE - 8;
                ex2 = x + CELL_SIZE - 8; ey2 = y + CELL_SIZE - 8;
            } else if (direction.x === -1 && direction.y === 0) {
                ex1 = x + 5; ey1 = y + 5;
                ex2 = x + 5; ey2 = y + CELL_SIZE - 8;
            } else {
                ex1 = x + CELL_SIZE - 8; ey1 = y + 5;
                ex2 = x + CELL_SIZE - 8; ey2 = y + CELL_SIZE - 8;
            }
            
            ctx.beginPath();
            ctx.arc(ex1 + 2, ey1 + 2, 2.5, 0, Math.PI * 2);
            ctx.arc(ex2 + 2, ey2 + 2, 2.5, 0, Math.PI * 2);
            ctx.fill();
        }
    });
    
    ctx.shadowBlur = 0;
    
    // Border
    ctx.strokeStyle = '#0f0';
    ctx.lineWidth = 3;
    ctx.strokeRect(0, 0, canvas.width, canvas.height);
}

function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
}

// Click to restart
canvas.addEventListener('click', () => {
    if (gameOver) initGame();
});

// Listen for test page messages
window.addEventListener('message', (event) => {
    if (event.data && event.data.type === 'gift') {
        handleGiftMessage(event.data);
    }
});

// Start
connectWebSocket();
initGame();