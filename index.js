(function () {
  "use strict";

  // =================================================================
  // --- КОНФИГУРАЦИЯ ИГРЫ ---
  // =================================================================
  var CONFIG = {
    MAP_WIDTH: 40,
    MAP_HEIGHT: 24,
    TILE_SIZE: 25,
    ROOMS_MIN: 5,
    ROOMS_MAX: 10,
    ROOM_SIZE_MIN: 4,
    ROOM_SIZE_MAX: 8,
    NUM_ENEMIES: 10,
    NUM_POTIONS: 10,
    NUM_SWORDS: 2,
    PLAYER_HP: 100,
    PLAYER_ATTACK: 10,
    ENEMY_HP: 30,
    ENEMY_ATTACK: 5,
    POTION_HEAL_AMOUNT: 25,
    SWORD_ATTACK_BONUS: 5,
    HEAL_ON_NEW_LEVEL: 50,
    ENEMY_TURN_INTERVAL: 800,
  };

  function getRandomInt(min, max) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
  }

  // =================================================================
  // --- СУЩНОСТИ ---
  // =================================================================
  function Entity(x, y) {
    this.x = x;
    this.y = y;
  }
  function Player(x, y) {
    Entity.call(this, x, y);
    this.hp = CONFIG.PLAYER_HP;
    this.maxHp = CONFIG.PLAYER_HP;
    this.attack = CONFIG.PLAYER_ATTACK;
  }
  function Enemy(x, y) {
    Entity.call(this, x, y);
    this.hp = CONFIG.ENEMY_HP;
    this.maxHp = CONFIG.ENEMY_HP;
    this.attack = CONFIG.ENEMY_ATTACK;
  }
  function Item(x, y, type) {
    Entity.call(this, x, y);
    this.type = type;
  }

  // =================================================================
  // --- ГЕНЕРАТОР КАРТЫ ---
  // =================================================================
  var MapGenerator = {
    generate: function () {
      var map = this.fillMapWithWalls();
      var rooms = this.createRooms(map);
      this.createCorridors(map, rooms);
      return map;
    },
    fillMapWithWalls: function () {
      var map = [];
      for (var y = 0; y < CONFIG.MAP_HEIGHT; y++) {
        map[y] = [];
        for (var x = 0; x < CONFIG.MAP_WIDTH; x++) {
          map[y][x] = { type: "wall", entity: null };
        }
      }
      return map;
    },
    createRooms: function (map) {
      var rooms = [];
      var numRooms = getRandomInt(CONFIG.ROOMS_MIN, CONFIG.ROOMS_MAX);
      for (var i = 0; i < numRooms; i++) {
        var room = {
          x: getRandomInt(1, CONFIG.MAP_WIDTH - CONFIG.ROOM_SIZE_MAX - 1),
          y: getRandomInt(1, CONFIG.MAP_HEIGHT - CONFIG.ROOM_SIZE_MAX - 1),
          width: getRandomInt(CONFIG.ROOM_SIZE_MIN, CONFIG.ROOM_SIZE_MAX),
          height: getRandomInt(CONFIG.ROOM_SIZE_MIN, CONFIG.ROOM_SIZE_MAX),
        };
        for (var y = room.y; y < room.y + room.height; y++) {
          for (var x = room.x; x < room.x + room.width; x++) {
            map[y][x].type = "floor";
          }
        }
        rooms.push(room);
      }
      return rooms;
    },
    createCorridors: function (map, rooms) {
      for (var i = 1; i < rooms.length; i++) {
        var centerA = {
          x: rooms[i - 1].x + Math.floor(rooms[i - 1].width / 2),
          y: rooms[i - 1].y + Math.floor(rooms[i - 1].height / 2),
        };
        var centerB = {
          x: rooms[i].x + Math.floor(rooms[i].width / 2),
          y: rooms[i].y + Math.floor(rooms[i].height / 2),
        };
        for (
          var x = Math.min(centerA.x, centerB.x);
          x <= Math.max(centerA.x, centerB.x);
          x++
        ) {
          map[centerA.y][x].type = "floor";
        }
        for (
          var y = Math.min(centerA.y, centerB.y);
          y <= Math.max(centerA.y, centerB.y);
          y++
        ) {
          map[y][centerB.x].type = "floor";
        }
      }
    },
  };

  // =================================================================
  // --- ОТРИСОВЩИК (Renderer) ---
  // =================================================================
  function Renderer(fieldElement, messageElement) {
    this.field = fieldElement;
    this.message = messageElement;
    this.field.style.width = CONFIG.MAP_WIDTH * CONFIG.TILE_SIZE + "px";
    this.field.style.height = CONFIG.MAP_HEIGHT * CONFIG.TILE_SIZE + "px";
  }

  Renderer.prototype.draw = function (map) {
    this.field.innerHTML = "";
    var fragment = document.createDocumentFragment();
    for (var y = 0; y < CONFIG.MAP_HEIGHT; y++) {
      for (var x = 0; x < CONFIG.MAP_WIDTH; x++) {
        var cell = map[y][x];
        var tile = document.createElement("div");
        var tileClass = "tile " + (cell.type === "wall" ? "wall" : "");
        if (cell.entity) {
          var entity = cell.entity;
          if (entity instanceof Player) tileClass += " player";
          else if (entity instanceof Enemy) tileClass += " enemy";
          else if (entity.type === "HP") tileClass += " health-potion";
          else if (entity.type === "SW") tileClass += " sword";
          if (entity.hp > 0) {
            var healthBar = document.createElement("div");
            healthBar.className = "health-bar";
            healthBar.style.width = (entity.hp / entity.maxHp) * 100 + "%";
            tile.appendChild(healthBar);
          }
        }
        tile.className = tileClass;
        tile.style.left = x * CONFIG.TILE_SIZE + "px";
        tile.style.top = y * CONFIG.TILE_SIZE + "px";
        fragment.appendChild(tile);
      }
    }
    this.field.appendChild(fragment);
  };

  Renderer.prototype.updateMessage = function (text) {
    this.message.textContent = text;
  };

  // =================================================================
  // --- ОСНОВНОЙ КЛАСС ИГРЫ ---
  // =================================================================
  function Game() {
    this.renderer = new Renderer(
      document.querySelector(".field"),
      document.querySelector(".game-message")
    );
    this.level = 0;
    this.map = null;
    this.player = null;
    this.entities = [];
    this.isGameOver = false;
    this.gameInterval = null;
  }

  Game.prototype.init = function () {
    this.setupInput();
    this.startNewLevel();
    this.startGameLoop();
  };

  Game.prototype.startNewLevel = function () {
    this.level++;
    this.renderer.updateMessage("Уровень " + this.level);
    this.map = MapGenerator.generate();
    this.entities = [];

    if (this.player) {
      this.player.attack = CONFIG.PLAYER_ATTACK; // Сброс бафа атаки
      this.player.hp = Math.min(
        this.player.maxHp,
        this.player.hp + CONFIG.HEAL_ON_NEW_LEVEL
      );
    } else {
      this.player = new Player(0, 0);
    }
    this.placeEntityAtRandom(this.player);
    this.placeMultipleEntities(Enemy, CONFIG.NUM_ENEMIES);
    this.placeMultipleEntities(Item, CONFIG.NUM_SWORDS, "SW");
    this.placeMultipleEntities(Item, CONFIG.NUM_POTIONS, "HP");
  };

  Game.prototype.placeEntityAtRandom = function (entity) {
    var pos = this.getRandomEmptyCell();
    if (pos) {
      entity.x = pos.x;
      entity.y = pos.y;
      this.addEntity(entity);
    }
  };

  Game.prototype.placeMultipleEntities = function (Constructor, count, type) {
    for (var i = 0; i < count; i++) {
      var entity = type ? new Constructor(0, 0, type) : new Constructor(0, 0);
      this.placeEntityAtRandom(entity);
    }
  };

  Game.prototype.addEntity = function (entity) {
    this.entities.push(entity);
    this.map[entity.y][entity.x].entity = entity;
  };

  Game.prototype.removeEntity = function (entity) {
    this.map[entity.y][entity.x].entity = null;
    this.entities = this.entities.filter(function (e) {
      return e !== entity;
    });
  };

  Game.prototype.getRandomEmptyCell = function () {
    var emptyCells = [];
    for (var y = 0; y < CONFIG.MAP_HEIGHT; y++) {
      for (var x = 0; x < CONFIG.MAP_WIDTH; x++) {
        if (this.map[y][x].type === "floor" && !this.map[y][x].entity) {
          emptyCells.push({ x: x, y: y });
        }
      }
    }
    return emptyCells.length > 0
      ? emptyCells[getRandomInt(0, emptyCells.length - 1)]
      : null;
  };

  // --- ИГРОВОЙ ЦИКЛ И УПРАВЛЕНИЕ ---

  Game.prototype.startGameLoop = function () {
    this.gameInterval = setInterval(
      this.gameLoop.bind(this),
      CONFIG.ENEMY_TURN_INTERVAL
    );
  };

  Game.prototype.gameLoop = function () {
    if (this.isGameOver) return;
    this.processEnemyTurns();
    this.renderer.draw(this.map);
    this.checkGameStatus();
  };

  Game.prototype.setupInput = function () {
    document.addEventListener("keydown", this.handleKeyDown.bind(this));
  };

  Game.prototype.handleKeyDown = function (event) {
    if (this.isGameOver) return;
    var dx = 0,
      dy = 0;
    switch (event.keyCode) {
      case 87:
        dy = -1;
        break;
      case 83:
        dy = 1;
        break;
      case 65:
        dx = -1;
        break;
      case 68:
        dx = 1;
        break;
      case 32:
        this.playerAttack();
        event.preventDefault();
        break;
    }
    if (dx !== 0 || dy !== 0) {
      this.tryMovePlayer(dx, dy);
    }
    this.renderer.draw(this.map);
    this.checkGameStatus();
  };

  Game.prototype.tryMovePlayer = function (dx, dy) {
    var newX = this.player.x + dx,
      newY = this.player.y + dy;
    if (
      newX < 0 ||
      newX >= CONFIG.MAP_WIDTH ||
      newY < 0 ||
      newY >= CONFIG.MAP_HEIGHT
    )
      return;
    var targetCell = this.map[newY][newX];
    if (
      targetCell.type === "wall" ||
      (targetCell.entity && !(targetCell.entity instanceof Item))
    )
      return;
    if (targetCell.entity) {
      this.playerPicksUpItem(targetCell.entity);
    }
    this.map[this.player.y][this.player.x].entity = null;
    this.player.x = newX;
    this.player.y = newY;
    this.map[newY][newX].entity = this.player;
  };

  Game.prototype.playerPicksUpItem = function (item) {
    if (item.type === "HP")
      this.player.hp = Math.min(
        this.player.maxHp,
        this.player.hp + CONFIG.POTION_HEAL_AMOUNT
      );
    else if (item.type === "SW")
      this.player.attack += CONFIG.SWORD_ATTACK_BONUS;
    this.removeEntity(item);
  };

  Game.prototype.playerAttack = function () {
    for (var dy = -1; dy <= 1; dy++) {
      for (var dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dy === 0) continue;
        var targetX = this.player.x + dx,
          targetY = this.player.y + dy;
        if (this.map[targetY] && this.map[targetY][targetX]) {
          var entity = this.map[targetY][targetX].entity;
          if (entity instanceof Enemy) {
            entity.hp -= this.player.attack;
            if (entity.hp <= 0) {
              this.removeEntity(entity);
            }
          }
        }
      }
    }
  };

  Game.prototype.processEnemyTurns = function () {
    var game = this;
    this.entities.forEach(function (entity) {
      if (entity instanceof Enemy && entity.hp > 0) {
        game.enemyAI(entity);
      }
    });
  };

  Game.prototype.enemyAI = function (enemy) {
    var dx = this.player.x - enemy.x,
      dy = this.player.y - enemy.y;
    if (Math.abs(dx) <= 1 && Math.abs(dy) <= 1) {
      this.player.hp -= enemy.attack;
      return;
    }
    var moveDx = getRandomInt(-1, 1),
      moveDy = getRandomInt(-1, 1);
    var newX = enemy.x + moveDx,
      newY = enemy.y + moveDy;
    if (
      newX >= 0 &&
      newX < CONFIG.MAP_WIDTH &&
      newY >= 0 &&
      newY < CONFIG.MAP_HEIGHT
    ) {
      var targetCell = this.map[newY][newX];
      if (targetCell.type === "floor" && !targetCell.entity) {
        this.map[enemy.y][enemy.x].entity = null;
        enemy.x = newX;
        enemy.y = newY;
        this.map[newY][newX].entity = enemy;
      }
    }
  };

  Game.prototype.checkGameStatus = function () {
    if (this.player.hp <= 0) {
      this.endGame("Игра окончена! Вы проиграли на уровне " + this.level + ".");
    } else if (
      !this.entities.some(function (e) {
        return e instanceof Enemy;
      })
    ) {
      this.startNewLevel();
    }
  };

  Game.prototype.endGame = function (message) {
    this.isGameOver = true;
    clearInterval(this.gameInterval);
    this.renderer.updateMessage(message);
  };

  window.Game = Game;
})();
