const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

// Base virtuelle fixe pour les calculs logiques (le CSS étire proprement le rendu)
canvas.width = 500;
canvas.height = 700;

const LANES_COUNT = 5;
const LANE_WIDTH = canvas.width / LANES_COUNT;

// Variables de jeu
let score = 0;
let gameActive = true;
let roadOffset = 0;
let baseSpeed = 480; // Vitesse de défilement en pixels par SECONDE (plus par frame)
let obstacles = [];
let keys = {};

// Temps pour le calcul du Delta Time
let lastTime = performance.now();

let touchLeft = false;
let touchRight = false;

// Inputs Clavier
window.addEventListener("keydown", (e) => keys[e.key.toLowerCase()] = true);
window.addEventListener("keyup", (e) => keys[e.key.toLowerCase()] = false);

// Inputs Tactiles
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
        this.speedX = 720; // Vitesse latérale par seconde
    }

    update(dt) {
        this.targetX = (this.lane * LANE_WIDTH) + (LANE_WIDTH / 2) - (this.width / 2);
        
        // Déplacement basé sur le temps écoulé (dt)
        if (this.x < this.targetX) this.x = Math.min(this.x + this.speedX * dt, this.targetX);
        if (this.x > this.targetX) this.x = Math.max(this.x - this.speedX * dt, this.targetX);
    }

    moveLeft() { if (this.lane > 0) this.lane--; }
    moveRight() { if (this.lane < LANES_COUNT - 1) this.lane++; }

    draw() {
        drawVehicle(this.x, this.y, this.width, this.height, '#0077ff', 'player');
    }
}

class Obstacle {
    constructor(lane, type) {
        this.lane = lane;
        this.type = type; 
        this.width = 45;
        this.height = type === 'truck' ? 130 : 80;
        this.x = (lane * LANE_WIDTH) + (LANE_WIDTH / 2) - (this.width / 2);
        this.y = -this.height;
        
        // Vitesses par seconde
        this.speedY = type === 'truck' ? 180 : 240; 
        
        this.isChangingLane = false;
        this.changeDirection = 0; 
        this.targetLane = lane;
        this.blinkTimer = 0;
        this.hasChanged = false; 
        this.laneChangeSpeed = 90; // Vitesse de glissade par seconde
    }

    update(dt) {
        this.y += this.speedY * dt;

        // Décision de tourner
        if (this.type === 'car_changer' && !this.hasChanged && this.y > 100 && this.y < canvas.height - 250 && !this.isChangingLane) {
            if (Math.random() < 0.015) { 
                let options = [];
                if (this.lane > 0) options.push(-1);
                if (this.lane < LANES_COUNT - 1) options.push(1);
                
                if (options.length > 0) {
                    let dir = options[Math.floor(Math.random() * options.length)];
                    let checkLane = this.lane + dir;

                    let isSafe = !obstacles.some(obs => {
                        if (obs === this) return false;
                        return obs.lane === checkLane && Math.abs(obs.y - this.y) < 140;
                    });

                    if (isSafe) {
                        this.changeDirection = dir;
                        this.targetLane = checkLane;
                        this.isChangingLane = true;
                    }
                }
            }
        }

        // Mouvement de changement de file
        if (this.isChangingLane) {
            this.blinkTimer += dt * 60; // Simulation de frames pour l'animation du clignotant
            if (this.blinkTimer > 60) { // Environ 1 seconde de clignotant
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
        if (this.type === 'truck') color = '#95a5a6'; 
        if (this.type === 'car_changer') color = '#e74c3c'; 

        drawVehicle(this.x, this.y, this.width, this.height, color, this.type, this.isChangingLane, this.blinkTimer, this.changeDirection);
    }
}

function drawVehicle(x, y, w, h, mainColor, type, isBlinking = false, blinkTimer = 0, dir = 0) {
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.3)';
    ctx.shadowBlur = 8;
    ctx.shadowOffsetY = 4;

    ctx.fillStyle = mainColor;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 8);
    ctx.fill();
    ctx.shadowColor = 'transparent'; 

    ctx.fillStyle = '#222';
    let glassY = type === 'truck' ? y + 25 : y + 20;
    ctx.fillRect(x + 5, glassY, w - 10, 15); 
    ctx.fillRect(x + 5, glassY + h/2, w - 10, 12); 

    ctx.fillStyle = '#fffef0';
    ctx.fillRect(x + 6, y + 2, 8, 4);
    ctx.fillRect(x + w - 14, y + 2, 8, 4);

    ctx.fillStyle = '#ff3333';
    ctx.fillRect(x + 4, y + h - 5, 8, 3);
    ctx.fillRect(x + w - 12, y + h - 5, 8, 3);

    if (isBlinking && Math.floor(blinkTimer / 15) % 2 === 0) {
        ctx.fillStyle = '#ffa500'; 
        if (dir === -1) { 
            ctx.fillRect(x - 2, y + 10, 4, 6); 
            ctx.fillRect(x - 2, y + h - 15, 4, 6); 
        } else if (dir === 1) { 
            ctx.fillRect(x + w - 2, y + 10, 4, 6); 
            ctx.fillRect(x + w - 2, y + h - 15, 4, 6); 
        }
    }

    if (type === 'truck') {
        ctx.strokeStyle = '#7f8c8d';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x + 5, y + 50);
        ctx.lineTo(x + w - 5, y + 50);
        ctx.stroke();
    }

    ctx.restore();
}

const player = new Player();
let spawnTimer = 0;

function spawnObstacles(dt) {
    spawnTimer += dt;
    if (spawnTimer > 0.8) { // Pop un groupe toutes les 0.8 secondes
        spawnTimer = 0;

        let count = Math.floor(Math.random() * 2) + 1; 
        let availableLanes = [0, 1, 2, 3, 4];

        for (let i = 0; i < count; i++) {
            if (availableLanes.length <= 2) break; 

            let laneIndex = Math.floor(Math.random() * availableLanes.length);
            let chosenLane = availableLanes[laneIndex];
            availableLanes.splice(laneIndex, 1); 

            let laneBlocked = obstacles.some(obs => obs.lane === chosenLane && obs.y < 160);
            if (laneBlocked) continue; 

            let randType = Math.random();
            let type = 'car_static';
            if (randType > 0.75) type = 'truck';
            else if (randType > 0.45) type = 'car_changer';

            obstacles.push(new Obstacle(chosenLane, type));
        }
    }
}

function drawRoad(dt) {
    ctx.fillStyle = '#2c3e50';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.6)';
    ctx.lineWidth = 3;
    ctx.setLineDash([30, 30]); 
    ctx.lineDashOffset = -roadOffset;

    for (let i = 1; i < LANES_COUNT; i++) {
        ctx.beginPath();
        ctx.moveTo(i * LANE_WIDTH, 0);
        ctx.lineTo(i * LANE_WIDTH, canvas.height);
        ctx.stroke();
    }
    ctx.setLineDash([]); 
    
    roadOffset += baseSpeed * dt;
    if (roadOffset > 60) roadOffset = 0;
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

// Boucle principale mise à jour avec calcul de temps (dt)
function gameLoop(currentTime) {
    if (!gameActive) return;

    // Calcul du temps écoulé en secondes depuis la dernière image
    let dt = (currentTime - lastTime) / 1000;
    if (dt > 0.1) dt = 0.1; // Sécurité si l'utilisateur change d'onglet
    lastTime = currentTime;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    handleInput();
    drawRoad(dt);

    player.update(dt);
    player.draw();

    spawnObstacles(dt);

    for (let i = obstacles.length - 1; i >= 0; i--) {
        let obs = obstacles[i];
        obs.update(dt);
        obs.draw();

        if (checkCollision(player, obs)) {
            gameOver();
        }

        if (obs.y > canvas.height) {
            obstacles.splice(i, 1);
            score += 10;
            document.getElementById("score-val").innerText = score;
            
            // Augmentation de la vitesse globale au fil du temps
            if (score % 100 === 0 && baseSpeed < 900) {
                baseSpeed += 30;
            }
        }
    }

    requestAnimationFrame(gameLoop);
}

function gameOver() {
    gameActive = false;
    document.getElementById("final-score").innerText = score;
    document.getElementById("game-over-screen").classList.remove("hidden");
}

function resetGame() {
    score = 0;
    baseSpeed = 480;
    obstacles = [];
    document.getElementById("score-val").innerText = score;
    document.getElementById("game-over-screen").classList.add("hidden");
    player.lane = 2;
    player.x = (canvas.width / 2) - (player.width / 2);
    touchLeft = false;
    touchRight = false;
    gameActive = true;
    lastTime = performance.now();
    requestAnimationFrame(gameLoop);
}

document.getElementById("restart-btn").addEventListener("click", resetGame);

// Lancement initial
requestAnimationFrame(gameLoop);
