const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

canvas.width = 500;
canvas.height = 700;

const LANES_COUNT = 5;
const LANE_WIDTH = canvas.width / LANES_COUNT;

// Variables de jeu
let score = 0;
let gameActive = true;
let roadOffset = 0;
let baseSpeed = 480; 
let obstacles = [];
let powerups = [];
let keys = {};

// Variables de Delta Time (Initialisation à null pour la première synchronisation)
let lastTime = null;

let touchLeft = false;
let touchRight = false;

// Variables du Buff Fantôme / Boost
let ghostMode = false;
let ghostTimer = 0;
let ghostDuration = 2.0; 
let ghostBlinkTimer = 0;
let scoreToGain = 0;

// Timers d'apparition
let spawnTimer = 0;
let powerupSpawnTimer = 0;

// Inputs Clavier
window.addEventListener("keydown", (e) => keys[e.key.toLowerCase()] = true);
window.addEventListener("keyup", (e) => keys[e.key.toLowerCase()] = false);

// Inputs Tactiles (Mobile)
document.getElementById("btn-left").addEventListener("pointerdown", (e) => { e.preventDefault(); touchLeft = true; });
document.getElementById("btn-left").addEventListener("pointerup", () => touchLeft = false);
document.getElementById("btn-left").addEventListener("pointerleave", () => touchLeft = false);

document.getElementById("btn-right").addEventListener("pointerdown", (e) => { e.preventDefault(); touchRight = true; });
document.getElementById("btn-right").addEventListener("pointerup", () => touchRight = false);
document.getElementById("btn-right").addEventListener("pointerleave", () => touchRight = false);

class Player {
    constructor() {
        this.width = 45;
        this.height = 80;
        this.x = (canvas.width / 2) - (this.width / 2);
        this.y = canvas.height - 160; 
        this.targetX = this.x; 
        this.lane = 2; 
        this.speedX = 900; 
    }

    update(dt) {
        this.targetX = (this.lane * LANE_WIDTH) + (LANE_WIDTH / 2) - (this.width / 2);
        if (this.x < this.targetX) this.x = Math.min(this.x + this.speedX * dt, this.targetX);
        if (this.x > this.targetX) this.x = Math.max(this.x - this.speedX * dt, this.targetX);
    }

    moveLeft() { if (this.lane > 0) this.lane--; }
    moveRight() { if (this.lane < LANES_COUNT - 1) this.lane++; }

    draw() {
        let isVisible = true;
        if (ghostMode) {
            if (ghostTimer < 0.8) {
                isVisible = Math.floor(ghostBlinkTimer * 12) % 2 === 0;
            } else {
                ctx.globalAlpha = 0.5; 
            }
        }
        if (isVisible) {
            drawVehicle(this.x, this.y, this.width, this.height, '#0077ff', 'player');
        }
        ctx.globalAlpha = 1.0; 
    }
}

class Obstacle {
    constructor(lane, type) {
        this.lane = lane;
        this.type = type; 
        this.width = 45;
        this.height = type === 'truck' ? 140 : 80; 
        this.x = (lane * LANE_WIDTH) + (LANE_WIDTH / 2) - (this.width / 2);
        this.y = -this.height;
        this.speedY = type === 'truck' ? 160 : 220; 
        
        this.isChangingLane = false;
        this.changeDirection = 0; 
        this.targetLane = lane;
        this.blinkTimer = 0;
        this.hasChanged = false; 
        this.laneChangeSpeed = 240; 
    }

    update(dt) {
        let actualSpeedY = ghostMode && ghostTimer > 0.3 ? this.speedY + baseSpeed * 2.5 : this.speedY;
        this.y += actualSpeedY * dt;

        if (this.type === 'car_changer' && !this.hasChanged && this.y > 50 && this.y < canvas.height - 300 && !this.isChangingLane && !ghostMode) {
            if (Math.random() < 0.02) { 
                let options = [];
                if (this.lane > 0) options.push(-1);
                if (this.lane < LANES_COUNT - 1) options.push(1);
                
                if (options.length > 0) {
                    let dir = options[Math.floor(Math.random() * options.length)];
                    let checkLane = this.lane + dir;

                    let isSafe = !obstacles.some(obs => {
                        if (obs === this) return false;
                        return obs.lane === checkLane && Math.abs(obs.y - this.y) < 160;
                    });

                    if (isSafe) {
                        this.changeDirection = dir;
                        this.targetLane = checkLane;
                        this.isChangingLane = true;
                    }
                }
            }
        }

        if (this.isChangingLane) {
            this.blinkTimer += dt * 60;
            if (this.blinkTimer > 20) { 
                let targetX = (this.targetLane * LANE_WIDTH) + (LANE_WIDTH / 2) - (this.width / 2);
                this.x += this.changeDirection * this.laneChangeSpeed * dt;
                
                if ((this.changeDirection === 1 && this.x >= targetX) || (this.changeDirection === -1 && this.x <= targetX)) {
                    this.lane = this.targetLane;
                    this.x = targetX;
                    this.isChangingLane = false;
                    this.hasChanged = true;
                }
            }
        }
    }

    draw() {
        let color = '#2ecc71'; 
        if (this.type === 'truck') color = '#7f8c8d'; 
        if (this.type === 'car_changer') color = '#e74c3c'; 

        drawVehicle(this.x, this.y, this.width, this.height, color, this.type, this.isChangingLane, this.blinkTimer, this.changeDirection);
    }
}

class PowerUp {
    constructor(lane) {
        this.lane = lane;
        this.width = 32;
        this.height = 32;
        this.x = (lane * LANE_WIDTH) + (LANE_WIDTH / 2) - (this.width / 2);
        this.y = -this.height;
        this.speedY = 200;
        this.pulse = 0;
    }

    update(dt) {
        let actualSpeedY = ghostMode && ghostTimer > 0.3 ? this.speedY + baseSpeed * 2.5 : this.speedY;
        this.y += actualSpeedY * dt;
        this.pulse += dt * 5;
    }

    draw() {
        ctx.save();
        ctx.shadowColor = '#f1c40f';
        ctx.shadowBlur = 12 + Math.sin(this.pulse) * 4;
        
        ctx.fillStyle = '#f1c40f';
        ctx.beginPath();
        ctx.arc(this.x + this.width/2, this.y + this.height/2, 15 + Math.sin(this.pulse)*2, 0, Math.PI * 2);
        ctx.fill();
        
        ctx.fillStyle = '#111';
        ctx.font = 'bold 16px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('G', this.x + this.width/2, this.y + this.height/2 + 1);
        ctx.restore();
    }
}

function drawVehicle(x, y, w, h, mainColor, type, isBlinking = false, blinkTimer = 0, dir = 0) {
    ctx.save();
    
    if (type === 'truck') {
        ctx.shadowColor = 'rgba(0, 0, 0, 0.4)';
        ctx.shadowBlur = 12;
        ctx.shadowOffsetY = 6;

        ctx.fillStyle = '#bdc3c7'; 
        ctx.beginPath();
        ctx.roundRect(x, y + 35, w, h - 35, 4);
        ctx.fill();
        
        ctx.strokeStyle = '#95a5a6';
        ctx.lineWidth = 2;
        for (let i = y + 48; i < y + h - 10; i += 16) {
            ctx.beginPath();
            ctx.moveTo(x + 4, i);
            ctx.lineTo(x + w - 4, i);
            ctx.stroke();
        }

        ctx.fillStyle = '#34495e'; 
        ctx.beginPath();
        ctx.roundRect(x + 2, y, w - 4, 32, 6);
        ctx.fill();

        ctx.shadowColor = 'transparent';

        ctx.fillStyle = '#111';
        ctx.fillRect(x + 6, y + 8, w - 12, 10); 
        
        ctx.fillStyle = '#34495e';
        ctx.fillRect(x - 3, y + 12, 3, 6);
        ctx.fillRect(x + w, y + 12, 3, 6);

        ctx.fillStyle = '#fffef0';
        ctx.fillRect(x + 5, y + 2, 6, 4);
        ctx.fillRect(x + w - 11, y + 2, 6, 4);
        
        ctx.fillStyle = '#c0392b';
        ctx.fillRect(x + 4, y + h - 5, 8, 3);
        ctx.fillRect(x + w - 12, y + h - 5, 8, 3);

    } else {
        ctx.shadowColor = 'rgba(0, 0, 0, 0.4)';
        ctx.shadowBlur = 10;
        ctx.shadowOffsetY = 5;

        ctx.fillStyle = mainColor;
        ctx.beginPath();
        ctx.roundRect(x, y, w, h, 10);
        ctx.fill();
        ctx.shadowColor = 'transparent'; 

        ctx.fillStyle = '#1e272e';
        ctx.beginPath();
        ctx.roundRect(x + 4, y + 18, w - 8, 16, 3); 
        ctx.fill();
        ctx.beginPath();
        ctx.roundRect(x + 4, y + h - 28, w - 8, 12, 3); 
        ctx.fill();

        ctx.fillStyle = '#ffffcc';
        ctx.fillRect(x + 5, y + 2, 7, 4);
        ctx.fillRect(x + w - 12, y + 2, 7, 4);

        ctx.fillStyle = '#ff2e2e';
        ctx.fillRect(x + 4, y + h - 4, 7, 3);
        ctx.fillRect(x + w - 11, y + h - 4, 7, 3);

        if (isBlinking && Math.floor(blinkTimer / 12) % 2 === 0) {
            ctx.fillStyle = '#ff9f43'; 
            if (dir === -1) { 
                ctx.fillRect(x - 3, y + 8, 4, 6); 
                ctx.fillRect(x - 3, y + h - 14, 4, 6); 
            } else if (dir === 1) { 
                ctx.fillRect(x + w - 1, y + 8, 4, 6); 
                ctx.fillRect(x + w - 1, y + h - 14, 4, 6); 
            }
        }
    }

    ctx.restore();
}

const player = new Player();

function spawnObstacles(dt) {
    spawnTimer += dt;
    if (spawnTimer > 0.85) { 
        spawnTimer = 0;

        let lanesToFillCount = Math.floor(Math.random() * 2) + 1; 
        let availableLanes = [0, 1, 2, 3, 4];
        availableLanes.sort(() => Math.random() - 0.5);

        for (let i = 0; i < lanesToFillCount; i++) {
            let chosenLane = availableLanes[i];

            let laneBlocked = obstacles.some(obs => obs.lane === chosenLane && obs.y < 180);
            if (laneBlocked) continue; 

            let randType = Math.random();
            let type = 'car_static';
            if (randType > 0.70) type = 'truck';
            else if (randType > 0.35) type = 'car_changer';

            obstacles.push(new Obstacle(chosenLane, type));
        }
    }

    powerupSpawnTimer += dt;
    if (powerupSpawnTimer > 7.0) { 
        powerupSpawnTimer = 0;
        if (!ghostMode) {
            let randomLane = Math.floor(Math.random() * LANES_COUNT);
            if (!obstacles.some(obs => obs.lane === randomLane && obs.y < 150)) {
                powerups.push(new PowerUp(randomLane));
            }
        }
    }
}

function drawRoad(dt) {
    ctx.fillStyle = '#2c3e50';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.6)';
    ctx.lineWidth = 3;
    ctx.setLineDash([30, 30]); 
    
    let effectiveSpeed = ghostMode && ghostTimer > 0.3 ? baseSpeed * 3.5 : baseSpeed;
    roadOffset += effectiveSpeed * dt;
    if (roadOffset > 60) roadOffset = 0;
    ctx.lineDashOffset = -roadOffset;

    for (let i = 1; i < LANES_COUNT; i++) {
        ctx.beginPath();
        ctx.moveTo(i * LANE_WIDTH, 0);
        ctx.lineTo(i * LANE_WIDTH, canvas.height);
        ctx.stroke();
    }
    ctx.setLineDash([]); 
}

function checkCollision(rect1, rect2) {
    return rect1.x < rect2.x + rect2.width &&
           rect1.x + rect1.width > rect2.x &&
           rect1.y < rect2.y + rect2.height &&
           rect1.y + rect1.height > rect2.y;
}

let leftPressed = false;
let rightPressed = false;

function handleInput() {
    if (keys['q'] || keys['a'] || keys['arrowleft'] || touchLeft) {
        if (!leftPressed) {
            player.moveLeft();
            leftPressed = true;
        }
    } else {
        leftPressed = false;
    }

    if (keys['d'] || keys['arrowright'] || touchRight) {
        if (!rightPressed) {
            player.moveRight();
            rightPressed = true;
        }
    } else {
        rightPressed = false;
    }
}

function gameLoop(currentTime) {
    if (!gameActive) return;

    // PROTECTION/SYNCHRONISATION INITIALE DU TEMPS
    if (!lastTime) {
        lastTime = currentTime;
        requestAnimationFrame(gameLoop);
        return;
    }

    let dt = (currentTime - lastTime) / 1000;
    if (dt > 0.1) dt = 0.1; 
    lastTime = currentTime;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    handleInput();
    drawRoad(dt);

    player.update(dt);

    if (ghostMode) {
        ghostTimer -= dt;
        ghostBlinkTimer += dt;
        
        if (scoreToGain > 0) {
            let chunk = Math.min(2, scoreToGain);
            score += chunk;
            scoreToGain -= chunk;
            document.getElementById("score-val").innerText = score;
        }

        if (ghostTimer <= 0) {
            ghostMode = false; 
        }
    }

    // Gestion des Bonus
    for (let i = powerups.length - 1; i >= 0; i--) {
        let p = powerups[i];
        p.update(dt);
        p.draw();

        if (checkCollision(player, p)) {
            powerups.splice(i, 1);
            ghostMode = true;
            ghostTimer = ghostDuration;
            scoreToGain = 100;
            ghostBlinkTimer = 0;
            continue;
        }

        if (p.y > canvas.height) {
            powerups.splice(i, 1);
        }
    }

    // Gestion des Obstacles
    spawnObstacles(dt); // Changement : Appelé explicitement ici avec un dt garanti sain

    for (let i = obstacles.length - 1; i >= 0; i--) {
        let obs = obstacles[i];
        obs.update(dt);
        obs.draw();

        if (!ghostMode && checkCollision(player, obs)) {
            gameOver();
        }

        if (obs.y > canvas.height) {
            obstacles.splice(i, 1);
            if (!ghostMode) {
                score += 10;
                document.getElementById("score-val").innerText = score;
                if (score % 100 === 0 && baseSpeed < 950) {
                    baseSpeed += 35;
                }
            }
        }
    }

    player.draw();

    requestAnimationFrame(gameLoop);
}

function gameOver() {
    gameActive = false;
    document.getElementById("final-score").innerText = score;
    document.getElementById("game-over-screen").classList.remove("hidden");
}

function resetGame() {
    score = 0;
    scoreToGain = 0;
    baseSpeed = 480;
    obstacles = [];
    powerups = [];
    ghostMode = false;
    ghostTimer = 0;
    spawnTimer = 0;        
    powerupSpawnTimer = 0; 
    document.getElementById("score-val").innerText = score;
    document.getElementById("game-over-screen").classList.add("hidden");
    player.lane = 2;
    player.x = (canvas.width / 2) - (player.width / 2);
    touchLeft = false;
    touchRight = false;
    gameActive = true;
    lastTime = null; // Reset à null pour forcer la synchronisation saine au redémarrage
    requestAnimationFrame(gameLoop);
}

document.getElementById("restart-btn").addEventListener("click", resetGame);

requestAnimationFrame(gameLoop);
