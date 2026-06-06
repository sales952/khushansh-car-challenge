"use client";

import { useEffect, useRef, useState, useCallback } from "react";

// Game Types
type GameState = "loading" | "menu" | "playing" | "paused" | "gameover" | "highscores";
type VehicleType = "car" | "bus" | "truck" | "auto" | "motorcycle" | "van";
type WeatherType = "sunny" | "cloudy" | "rain";

interface Vehicle {
  id: number;
  x: number;
  y: number;
  width: number;
  height: number;
  speed: number;
  type: VehicleType;
  color: string;
  lane: number;
  lastLaneChange: number;
  targetX: number;
}

interface RoadObject {
  id: number;
  x: number;
  y: number;
  type: "tree" | "sign" | "building" | "fuel" | "toll" | "bridge" | "direction" | "flyover";
  lane: number;
}

interface Particle {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
  size: number;
}

interface Celebration {
  id: string;
  title: string;
  emoji: string;
  color: string;
  y: number;
}

interface Combo {
  count: number;
  timer: number;
  lastAction: string;
}

// Game Constants
const LANE_COUNT = 4;
const PLAYER_WIDTH = 48;
const PLAYER_HEIGHT = 85;
const MAX_SPEED = 200;
const ACCELERATION = 3;
const BRAKING = 4;
const FRICTION = 0.3;
const STEERING_SPEED = 6;
const NITRO_BOOST = 80;
const NITRO_DURATION = 3000;

// Vehicle configurations
const VEHICLE_CONFIGS: Record<VehicleType, { width: number; height: number; speed: number }> = {
  car: { width: 48, height: 85, speed: 60 },
  bus: { width: 65, height: 130, speed: 50 },
  truck: { width: 70, height: 150, speed: 45 },
  auto: { width: 50, height: 70, speed: 40 },
  motorcycle: { width: 28, height: 55, speed: 70 },
  van: { width: 55, height: 95, speed: 55 },
};

// Vehicle colors for Indian traffic
const VEHICLE_COLORS: Record<VehicleType, string[]> = {
  car: ["#FF4444", "#44FF44", "#4444FF", "#FFFF44", "#FF8844", "#FFFFFF", "#C0C0C0", "#44FFFF"],
  bus: ["#FF3333", "#3366FF", "#33AA33", "#FFAA00", "#AA33FF"],
  truck: ["#8B4513", "#4682B4", "#556B2F", "#CD853F", "#696969"],
  auto: ["#FF8C00", "#FFD700", "#FFA500", "#FF6347"],
  motorcycle: ["#FF1493", "#00CED1", "#FF4500", "#7FFF00", "#9370DB"],
  van: ["#9370DB", "#20B2AA", "#F0E68C", "#FFB6C1", "#FFA07A"],
};

// Engine frequencies for different vehicle types
const ENGINE_FREQUENCIES: Record<VehicleType, number> = {
  car: 120,
  bus: 80,
  truck: 60,
  auto: 180,
  motorcycle: 200,
  van: 100,
};

export default function KhushanshCarChallenge() {
  // Game State
  const [gameState, setGameState] = useState<GameState>("loading");
  const [loadingProgress, setLoadingProgress] = useState(0);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const animationRef = useRef<number>(0);
  const lastTimeRef = useRef<number>(0);

  // Audio Context
  const audioContextRef = useRef<AudioContext | null>(null);
  const engineOscRef = useRef<OscillatorNode | null>(null);
  const engineGainRef = useRef<GainNode | null>(null);

  // Game Data
  const [score, setScore] = useState(0);
  const [distance, setDistance] = useState(0);
  const [highScore, setHighScore] = useState(0);
  const [highScores, setHighScores] = useState<{ score: number; distance: number; date: string }[]>([]);
  const [speed, setSpeed] = useState(0);
  const [nitro, setNitro] = useState(100);
  const [isNitroActive, setIsNitroActive] = useState(false);
  const [dayNightCycle, setDayNightCycle] = useState(0);
  const [weather, setWeather] = useState<WeatherType>("sunny");
  const [celebrations, setCelebrations] = useState<Celebration[]>([]);
  const [honkWave, setHonkWave] = useState<{ x: number; y: number; r: number } | null>(null);
  const [screenShake, setScreenShake] = useState(0);
  const [combo, setCombo] = useState<Combo>({ count: 0, timer: 0, lastAction: "" });
  const [survivalTime, setSurvivalTime] = useState(0);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [musicEnabled, setMusicEnabled] = useState(true);

  // Game Objects
  const trafficRef = useRef<Vehicle[]>([]);
  const roadObjectsRef = useRef<RoadObject[]>([]);
  const particlesRef = useRef<Particle[]>([]);
  const nextIdRef = useRef(1);
  const roadOffsetRef = useRef(0);
  const scoreRef = useRef(0);
  const speedRef = useRef(0);
  const playerXRef = useRef(0);
  const distanceRef = useRef(0);
  const keysRef = useRef<{ [key: string]: boolean }>({});
  const overtakenVehiclesRef = useRef<Set<number>>(new Set());
  const nitroEndTimeRef = useRef(0);
  const dayNightTimerRef = useRef(0);
  const weatherTimerRef = useRef(0);
  const difficultyRef = useRef(1);
  const survivalTimerRef = useRef(0);
  const nearMissScoresRef = useRef<Set<number>>(new Set());

  // Touch controls
  const [touchControls, setTouchControls] = useState({
    left: false,
    right: false,
    accel: false,
    brake: false,
  });

  // Initialize audio context
  const initAudio = useCallback(() => {
    if (!audioContextRef.current && typeof window !== "undefined") {
      audioContextRef.current = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
    }
  }, []);

  // Play engine sound
  const updateEngineSound = useCallback((currentSpeed: number) => {
    if (!soundEnabled || !audioContextRef.current) return;
    
    const frequency = 60 + (currentSpeed / MAX_SPEED) * 150;
    
    if (!engineOscRef.current) {
      engineOscRef.current = audioContextRef.current.createOscillator();
      engineGainRef.current = audioContextRef.current.createGain();
      
      if (engineOscRef.current && engineGainRef.current) {
        engineOscRef.current.type = "sawtooth";
        engineOscRef.current.frequency.value = frequency;
        engineGainRef.current.gain.value = 0.05;
        
        engineOscRef.current.connect(engineGainRef.current);
        engineGainRef.current.connect(audioContextRef.current.destination);
        engineOscRef.current.start();
      }
    } else {
      engineOscRef.current.frequency.setValueAtTime(frequency, audioContextRef.current.currentTime);
    }
  }, [soundEnabled]);

  // Play sound effect
  const playSound = useCallback((type: "honk" | "overtake" | "bonus" | "celebration" | "crash") => {
    if (!soundEnabled || !audioContextRef.current) return;
    
    const ctx = audioContextRef.current;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    
    osc.connect(gain);
    gain.connect(ctx.destination);
    
    switch (type) {
      case "honk":
        osc.frequency.value = 150;
        osc.type = "sawtooth";
        gain.gain.setValueAtTime(0.1, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.5);
        osc.start();
        osc.stop(ctx.currentTime + 0.5);
        break;
      case "overtake":
        osc.frequency.value = 800;
        osc.type = "sine";
        gain.gain.setValueAtTime(0.05, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.2);
        osc.start();
        osc.stop(ctx.currentTime + 0.2);
        break;
      case "bonus":
        osc.frequency.value = 600;
        osc.type = "sine";
        gain.gain.setValueAtTime(0.05, ctx.currentTime);
        gain.gain.linearRampToValueAtTime(0.08, ctx.currentTime + 0.1);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.3);
        osc.start();
        osc.stop(ctx.currentTime + 0.3);
        break;
      case "celebration":
        for (let i = 0; i < 4; i++) {
          setTimeout(() => {
            const osc2 = ctx.createOscillator();
            const gain2 = ctx.createGain();
            osc2.connect(gain2);
            gain2.connect(ctx.destination);
            osc2.frequency.value = 440 + i * 220;
            osc2.type = "triangle";
            gain2.gain.setValueAtTime(0.05, ctx.currentTime);
            gain2.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.3);
            osc2.start();
            osc2.stop(ctx.currentTime + 0.3);
          }, i * 100);
        }
        break;
      case "crash":
        osc.frequency.value = 80;
        osc.type = "sawtooth";
        gain.gain.setValueAtTime(0.2, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.5);
        osc.start();
        osc.stop(ctx.currentTime + 0.5);
        break;
    }
  }, [soundEnabled]);

  // Initialize game
  useEffect(() => {
    // Simulate loading
    let progress = 0;
    const loadingInterval = setInterval(() => {
      progress += 8;
      setLoadingProgress(Math.min(100, progress));
      if (progress >= 100) {
        clearInterval(loadingInterval);
        setTimeout(() => setGameState("menu"), 300);
      }
    }, 40);

    // Load high scores
    try {
      const saved = localStorage.getItem("khushansh-highscores");
      if (saved) {
        const parsed = JSON.parse(saved);
        setHighScores(parsed.slice(0, 10));
        if (parsed.length > 0) setHighScore(parsed[0].score);
      }
    } catch {}

    return () => {
      clearInterval(loadingInterval);
      if (engineOscRef.current) {
        engineOscRef.current.stop();
        engineOscRef.current = null;
      }
    };
  }, []);

  // Keyboard controls
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      keysRef.current[e.key] = true;
      if (e.key === "h" || e.key === "H") triggerHonk();
      if (e.key === "n" || e.key === "N") triggerNitro();
      if (e.key === "Escape" && gameState === "playing") setGameState("paused");
      if (e.key === " " && gameState === "paused") setGameState("playing");
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      keysRef.current[e.key] = false;
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
    };
  }, [gameState]);

  // Get lane positions
  const getLaneX = useCallback((lane: number, canvasWidth: number) => {
    const roadWidth = Math.min(canvasWidth * 0.9, 450);
    const laneWidth = roadWidth / LANE_COUNT;
    const roadLeft = (canvasWidth - roadWidth) / 2;
    return roadLeft + lane * laneWidth + laneWidth / 2;
  }, []);

  // Spawn traffic with improved logic
  const spawnTraffic = useCallback((canvasWidth: number, canvasHeight: number) => {
    const types: VehicleType[] = ["car", "bus", "truck", "auto", "motorcycle", "van"];
    const difficulty = difficultyRef.current;
    const lane = Math.floor(Math.random() * LANE_COUNT);
    const type = types[Math.floor(Math.random() * types.length)];
    const config = VEHICLE_CONFIGS[type];
    const colors = VEHICLE_COLORS[type];
    const color = colors[Math.floor(Math.random() * colors.length)];

    const vehicle: Vehicle = {
      id: nextIdRef.current++,
      x: getLaneX(lane, canvasWidth),
      y: -config.height - Math.random() * 100,
      width: config.width,
      height: config.height,
      speed: config.speed + Math.random() * 30 - difficulty * 5,
      type,
      color,
      lane,
      lastLaneChange: 0,
      targetX: getLaneX(lane, canvasWidth),
    };

    // Improved collision avoidance
    const minGap = Math.max(100, 200 - difficulty * 20);
    const tooClose = trafficRef.current.some(
      (v) => v.lane === lane && Math.abs(v.y - vehicle.y) < minGap + v.height
    );

    if (!tooClose && Math.random() < 0.7 + difficulty * 0.1) {
      trafficRef.current.push(vehicle);
    }
  }, [getLaneX]);

  // Spawn environment objects
  const spawnEnvironment = useCallback((canvasWidth: number, canvasHeight: number) => {
    const types: RoadObject["type"][] = ["tree", "sign", "building", "fuel", "toll", "bridge", "direction", "flyover"];
    const type = types[Math.floor(Math.random() * types.length)];
    const side = Math.random() > 0.5 ? 0 : 1;
    const roadWidth = Math.min(canvasWidth * 0.9, 450);
    const roadLeft = (canvasWidth - roadWidth) / 2;
    
    let x: number;
    if (type === "bridge" || type === "flyover") {
      x = canvasWidth / 2;
    } else if (side === 0) {
      x = roadLeft - 80 - Math.random() * 60;
    } else {
      x = roadLeft + roadWidth + 80 + Math.random() * 60;
    }

    const obj: RoadObject = {
      id: nextIdRef.current++,
      x,
      y: type === "bridge" || type === "flyover" ? -300 : -150,
      type,
      lane: 0,
    };

    roadObjectsRef.current.push(obj);
  }, []);

  // Trigger honk
  const triggerHonk = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    
    setHonkWave({ x: canvas.width / 2, y: canvas.height - 150, r: 0 });
    playSound("honk");
    
    // Add particles for honk
    for (let i = 0; i < 10; i++) {
      particlesRef.current.push({
        id: nextIdRef.current++,
        x: canvas.width / 2 + (Math.random() - 0.5) * 60,
        y: canvas.height - 150,
        vx: (Math.random() - 0.5) * 5,
        vy: -5 - Math.random() * 5,
        life: 1,
        color: "#FFD700",
        size: 3,
      });
    }
    
    // Traffic reaction
    trafficRef.current.forEach((v) => {
      const dy = v.y - (canvas.height - 100);
      if (Math.abs(dy) < 250 && Math.abs(v.x - playerXRef.current) < 200) {
        v.speed *= 1.15;
        particlesRef.current.push({
          id: nextIdRef.current++,
          x: v.x,
          y: v.y,
          vx: (Math.random() - 0.5) * 3,
          vy: -2,
          life: 0.5,
          color: "#FF4444",
          size: 4,
        });
      }
    });
  }, [playSound]);

  // Trigger nitro
  const triggerNitro = useCallback(() => {
    if (nitro > 20 && !isNitroActive) {
      setNitro((n) => n - 20);
      setIsNitroActive(true);
      nitroEndTimeRef.current = Date.now() + NITRO_DURATION;
      
      const canvas = canvasRef.current;
      if (canvas) {
        for (let i = 0; i < 30; i++) {
          particlesRef.current.push({
            id: nextIdRef.current++,
            x: canvas.width / 2 + (Math.random() - 0.5) * 40,
            y: canvas.height - 100 + 40,
            vx: (Math.random() - 0.5) * 15,
            vy: -15 - Math.random() * 15,
            life: 1.5,
            color: `hsl(${Math.random() * 60 + 10}, 100%, 60%)`,
            size: Math.random() * 6 + 3,
          });
        }
      }
    }
  }, [nitro, isNitroActive]);

  // Show celebration
  const showCelebration = useCallback((title: string, emoji: string, color: string) => {
    const id = Date.now().toString();
    playSound("celebration");
    setCelebrations((prev) => [...prev, { id, title, emoji, color, y: -100 }]);
    setTimeout(() => {
      setCelebrations((prev) => prev.filter((c) => c.id !== id));
    }, 2500);
  }, [playSound]);

  // Combo system
  const addCombo = useCallback((action: string) => {
    setCombo((prev) => {
      const now = Date.now();
      if (now - prev.timer < 3000 && prev.lastAction !== action) {
        const newCount = prev.count + 1;
        if (newCount >= 5) {
          showCelebration(`x${newCount} Combo!`, "🔥", "#FF4500");
          scoreRef.current += newCount * 50;
          playSound("bonus");
        }
        return { count: newCount, timer: now, lastAction: action };
      }
      return { count: 1, timer: now, lastAction: action };
    });
  }, [showCelebration, playSound]);

  // End game
  const endGame = useCallback(() => {
    playSound("crash");
    setScreenShake(20);
    setGameState("gameover");
    
    if (engineOscRef.current) {
      engineOscRef.current.stop();
      engineOscRef.current = null;
    }
    
    const newScore = {
      score: Math.floor(scoreRef.current),
      distance: Math.floor(distanceRef.current),
      date: new Date().toLocaleDateString(),
    };
    
    const newHighScores = [...highScores, newScore]
      .sort((a, b) => b.score - a.score)
      .slice(0, 10);
    
    setHighScores(newHighScores);
    localStorage.setItem("khushansh-highscores", JSON.stringify(newHighScores));
    
    if (newHighScores[0]?.score === newScore.score && newScore.score > 0) {
      setHighScore(newScore.score);
    }
  }, [highScores, playSound]);

  // Start game
  const startGame = useCallback(() => {
    initAudio();
    scoreRef.current = 0;
    setScore(0);
    setDistance(0);
    distanceRef.current = 0;
    speedRef.current = 0;
    setSpeed(0);
    setNitro(100);
    setIsNitroActive(false);
    setCombo({ count: 0, timer: 0, lastAction: "" });
    setSurvivalTime(0);
    survivalTimerRef.current = 0;
    difficultyRef.current = 1;
    setWeather("sunny");
    trafficRef.current = [];
    roadObjectsRef.current = [];
    particlesRef.current = [];
    overtakenVehiclesRef.current = new Set();
    nearMissScoresRef.current = new Set();
    setGameState("playing");
    showCelebration("Go!", "🏁", "#00FF00");
  }, [initAudio, showCelebration]);

  // Game loop
  useEffect(() => {
    if (gameState !== "playing") {
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current);
        animationRef.current = 0;
      }
      return;
    }

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const resizeCanvas = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
      playerXRef.current = canvas.width / 2;
    };
    resizeCanvas();
    window.addEventListener("resize", resizeCanvas);

    playerXRef.current = canvas.width / 2;

    const gameLoop = (timestamp: number) => {
      const deltaTime = Math.min((timestamp - lastTimeRef.current) / 1000, 0.1);
      lastTimeRef.current = timestamp;

      // Screen shake
      ctx.save();
      if (screenShake > 0) {
        const shakeX = (Math.random() - 0.5) * screenShake;
        const shakeY = (Math.random() - 0.5) * screenShake;
        ctx.translate(shakeX, shakeY);
        setScreenShake((s) => Math.max(0, s - 1));
      }

      const roadWidth = Math.min(canvas.width * 0.9, 450);
      const roadLeft = (canvas.width - roadWidth) / 2;
      const laneWidth = roadWidth / LANE_COUNT;

      // Weather and day/night
      dayNightTimerRef.current += deltaTime;
      if (dayNightTimerRef.current > 45) {
        dayNightTimerRef.current = 0;
        setDayNightCycle((prev) => prev > 0.5 ? 0 : 1);
      }

      weatherTimerRef.current += deltaTime;
      if (weatherTimerRef.current > 30) {
        weatherTimerRef.current = 0;
        const weathers: WeatherType[] = ["sunny", "cloudy", "rain"];
        setWeather(weathers[Math.floor(Math.random() * weathers.length)]);
      }

      // Update difficulty
      const currentDifficulty = Math.floor(distanceRef.current / 1) + 1;
      if (currentDifficulty !== difficultyRef.current) {
        difficultyRef.current = currentDifficulty;
        showCelebration(`Level ${currentDifficulty}!`, "⚡", "#FFD700");
      }

      // Background with weather
      let bgGradient = ctx.createLinearGradient(0, 0, 0, canvas.height);
      const isNight = dayNightCycle > 0.5;
      
      if (weather === "rain") {
        bgGradient.addColorStop(0, isNight ? "#1a1a3a" : "#556B2F");
        bgGradient.addColorStop(1, isNight ? "#2a2a4a" : "#6B8E23");
      } else if (weather === "cloudy") {
        bgGradient.addColorStop(0, isNight ? "#2a2a3a" : "#708090");
        bgGradient.addColorStop(1, isNight ? "#3a3a4a" : "#90A0A0");
      } else {
        bgGradient.addColorStop(0, isNight ? "#1a1a2e" : "#87CEEB");
        bgGradient.addColorStop(1, isNight ? "#2a2a3e" : "#B0E0E6");
      }
      
      ctx.fillStyle = bgGradient;
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Rain effect
      if (weather === "rain") {
        ctx.strokeStyle = "rgba(174, 194, 224, 0.5)";
        ctx.lineWidth = 1;
        for (let i = 0; i < 50; i++) {
          const rx = Math.random() * canvas.width;
          const ry = Math.random() * canvas.height;
          ctx.beginPath();
          ctx.moveTo(rx, ry);
          ctx.lineTo(rx - 5, ry + 15);
          ctx.stroke();
        }
      }

      // Road
      ctx.fillStyle = isNight ? "#2a2a3a" : "#333";
      ctx.fillRect(roadLeft, 0, roadWidth, canvas.height);
      
      // Road texture lines
      ctx.strokeStyle = isNight ? "#444" : "#FFF";
      ctx.setLineDash([20, 20]);
      ctx.lineWidth = 2;
      roadOffsetRef.current = (roadOffsetRef.current + speedRef.current * deltaTime * 2.5) % 40;
      
      for (let i = 1; i < LANE_COUNT; i++) {
        const x = roadLeft + (i * roadWidth) / LANE_COUNT;
        ctx.beginPath();
        ctx.setLineDash([20, 20]);
        ctx.lineDashOffset = -roadOffsetRef.current;
        ctx.moveTo(x, 0);
        ctx.lineTo(x, canvas.height);
        ctx.stroke();
      }
      ctx.setLineDash([]);

      // Shoulder markings
      ctx.strokeStyle = "#FFF";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(roadLeft + 5, 0);
      ctx.lineTo(roadLeft + 5, canvas.height);
      ctx.moveTo(roadLeft + roadWidth - 5, 0);
      ctx.lineTo(roadLeft + roadWidth - 5, canvas.height);
      ctx.stroke();

      // Roadside
      ctx.fillStyle = weather === "rain" ? (isNight ? "#0d2d0d" : "#1a4a1a") : (isNight ? "#1a3a1a" : "#228B22");
      ctx.fillRect(0, 0, roadLeft - 20, canvas.height);
      ctx.fillRect(roadLeft + roadWidth + 20, 0, canvas.width - roadLeft - roadWidth - 20, canvas.height);

      // Update and draw environment
      roadObjectsRef.current = roadObjectsRef.current.filter((obj) => {
        obj.y += speedRef.current * deltaTime * 3;
        
        ctx.save();
        const scale = 0.8 + Math.sin(timestamp * 0.001) * 0.05;
        
        if (obj.type === "tree") {
          // Draw tree with shadow
          ctx.fillStyle = "rgba(0,0,0,0.2)";
          ctx.beginPath();
          ctx.ellipse(obj.x + 5, obj.y + 25, 20, 8, 0, 0, Math.PI * 2);
          ctx.fill();
          
          ctx.fillStyle = isNight ? "#0d4d0d" : "#228B22";
          ctx.beginPath();
          ctx.arc(obj.x, obj.y, 30, 0, Math.PI * 2);
          ctx.fill();
          
          // Highlights
          ctx.fillStyle = isNight ? "#1a5a1a" : "#32CD32";
          ctx.beginPath();
          ctx.arc(obj.x - 10, obj.y - 10, 15, 0, Math.PI * 2);
          ctx.fill();
          
          ctx.fillStyle = "#8B4513";
          ctx.fillRect(obj.x - 6, obj.y + 20, 12, 25);
        } else if (obj.type === "sign") {
          ctx.fillStyle = "#4169E1";
          ctx.fillRect(obj.x - 35, obj.y, 70, 45);
          ctx.fillStyle = "#FFF";
          ctx.font = "bold 14px Arial";
          ctx.textAlign = "center";
          ctx.fillText("NH-44", obj.x, obj.y + 28);
          ctx.fillStyle = "#888";
          ctx.fillRect(obj.x - 4, obj.y + 45, 8, 40);
          ctx.fillStyle = "#555";
          ctx.fillRect(obj.x - 25, obj.y + 85, 50, 5);
        } else if (obj.type === "building") {
          // Building shadow
          ctx.fillStyle = "rgba(0,0,0,0.2)";
          ctx.fillRect(obj.x - 40, obj.y + 55, 85, 10);
          
          ctx.fillStyle = isNight ? "#3a3a50" : "#DEB887";
          ctx.fillRect(obj.x - 40, obj.y, 80, 60);
          ctx.fillStyle = isNight ? "#4a4a60" : "#CD853F";
          ctx.fillRect(obj.x - 35, obj.y + 5, 70, 50);
          
          // Windows
          ctx.fillStyle = isNight ? "#FFD700" : "#87CEEB";
          for (let wx = 0; wx < 2; wx++) {
            for (let wy = 0; wy < 2; wy++) {
              ctx.fillRect(obj.x - 25 + wx * 35, obj.y + 10 + wy * 20, 20, 15);
            }
          }
          ctx.fillStyle = "#8B4513";
          ctx.fillRect(obj.x - 12, obj.y + 45, 24, 15);
        } else if (obj.type === "fuel") {
          ctx.fillStyle = "#FF4444";
          ctx.fillRect(obj.x - 60, obj.y, 120, 55);
          ctx.fillStyle = "#FFF";
          ctx.fillRect(obj.x - 55, obj.y + 5, 110, 45);
          ctx.fillStyle = "#FF4444";
          ctx.font = "bold 16px Arial";
          ctx.textAlign = "center";
          ctx.fillText("⛽ HPCL", obj.x, obj.y + 25);
          ctx.font = "12px Arial";
          ctx.fillText("PETROL PUMP", obj.x, obj.y + 40);
          ctx.fillStyle = "#888";
          ctx.fillRect(obj.x - 65, obj.y + 55, 130, 8);
        } else if (obj.type === "toll") {
          ctx.fillStyle = "#FFD700";
          ctx.fillRect(roadLeft - 20, obj.y, roadWidth + 40, 80);
          ctx.fillStyle = "#333";
          for (let i = 1; i < LANE_COUNT; i++) {
            const tx = roadLeft + (i * roadWidth) / LANE_COUNT;
            ctx.fillRect(tx - 4, obj.y + 10, 8, 60);
          }
          ctx.fillStyle = "#FF0000";
          ctx.font = "bold 18px Arial";
          ctx.textAlign = "center";
          ctx.fillText("🚧 TOLL PLAZA", canvas.width / 2, obj.y - 10);
        } else if (obj.type === "bridge") {
          ctx.fillStyle = "#808080";
          ctx.fillRect(0, obj.y, canvas.width, 300);
          ctx.fillStyle = "#696969";
          for (let bx = 0; bx < canvas.width; bx += 100) {
            ctx.fillRect(bx, obj.y, 5, 300);
          }
          ctx.fillStyle = "#505050";
          ctx.fillRect(0, obj.y + 295, canvas.width, 5);
        } else if (obj.type === "flyover") {
          ctx.fillStyle = "#A9A9A9";
          ctx.fillRect(0, obj.y, canvas.width, 150);
          ctx.fillStyle = "#808080";
          ctx.fillRect(100, obj.y + 145, 20, 200);
          ctx.fillRect(canvas.width - 120, obj.y + 145, 20, 200);
          ctx.fillStyle = "#FFF";
          ctx.fillRect(0, obj.y + 145, canvas.width, 5);
        } else if (obj.type === "direction") {
          ctx.fillStyle = "#228B22";
          ctx.fillRect(obj.x - 45, obj.y, 90, 60);
          ctx.fillStyle = "#FFF";
          ctx.font = "bold 13px Arial";
          ctx.textAlign = "center";
          ctx.fillText("➡️ DELHI", obj.x, obj.y + 22);
          ctx.fillText("MUMBAI ⬅️", obj.x, obj.y + 42);
          ctx.fillStyle = "#888";
          ctx.fillRect(obj.x - 4, obj.y + 60, 8, 35);
          ctx.fillStyle = "#555";
          ctx.fillRect(obj.x - 30, obj.y + 95, 60, 5);
        }
        ctx.restore();

        return obj.y < canvas.height + 200;
      });

      // Spawn environment
      if (Math.random() < 0.025) {
        spawnEnvironment(canvas.width, canvas.height);
      }

      // Handle nitro
      if (isNitroActive && Date.now() > nitroEndTimeRef.current) {
        setIsNitroActive(false);
      }

      // Update speed (NO automatic reduction except friction)
      let targetSpeed = speedRef.current;
      const isAccelerating = keysRef.current["ArrowUp"] || touchControls.accel || keysRef.current["w"] || keysRef.current["W"];
      const isBraking = keysRef.current["ArrowDown"] || touchControls.brake || keysRef.current["s"] || keysRef.current["S"];
      
      if (isAccelerating) {
        targetSpeed += ACCELERATION;
      } else if (isBraking) {
        targetSpeed -= BRAKING;
      } else {
        targetSpeed -= FRICTION; // Only friction when no input
      }

      if (isNitroActive) {
        targetSpeed += NITRO_BOOST * deltaTime;
      }

      targetSpeed = Math.max(0, Math.min(targetSpeed, MAX_SPEED));
      speedRef.current = targetSpeed;
      setSpeed(Math.round(targetSpeed));

      // Update engine sound
      updateEngineSound(targetSpeed);

      // Nitro recharge
      if (!isNitroActive && nitro < 100) {
        setNitro((n) => Math.min(100, n + deltaTime * 8));
      }

      // Update distance and survival time
      const distanceDelta = (speedRef.current / 3600) * deltaTime * 10;
      distanceRef.current += distanceDelta;
      setDistance(Math.floor(distanceRef.current));
      
      survivalTimerRef.current += deltaTime;
      if (survivalTimerRef.current >= 10) {
        survivalTimerRef.current = 0;
        scoreRef.current += 100;
        setScore(scoreRef.current);
        showCelebration("Survival Bonus!", "⏱️", "#00FF00");
      }

      // Steering
      const isLeft = keysRef.current["ArrowLeft"] || touchControls.left || keysRef.current["a"] || keysRef.current["A"];
      const isRight = keysRef.current["ArrowRight"] || touchControls.right || keysRef.current["d"] || keysRef.current["D"];
      
      const speedFactor = Math.min(speedRef.current / 30 + 0.5, 2.5);
      
      if (isLeft && playerXRef.current > roadLeft + laneWidth/2) {
        playerXRef.current -= STEERING_SPEED * speedFactor;
      }
      if (isRight && playerXRef.current < roadLeft + roadWidth - laneWidth/2) {
        playerXRef.current += STEERING_SPEED * speedFactor;
      }

      // Update and draw traffic
      trafficRef.current = trafficRef.current.filter((vehicle) => {
        vehicle.y += (speedRef.current - vehicle.speed) * deltaTime * 3;
        
        // AI lane changes based on difficulty
        if (Date.now() - vehicle.lastLaneChange > 2000 - difficultyRef.current * 200 && Math.random() < 0.02) {
          const newLane = Math.max(0, Math.min(LANE_COUNT - 1, vehicle.lane + (Math.random() > 0.5 ? 1 : -1)));
          const canChange = !trafficRef.current.some(v => 
            v.id !== vehicle.id && v.lane === newLane && Math.abs(v.y - vehicle.y) < 150
          );
          if (canChange) {
            vehicle.lane = newLane;
            vehicle.targetX = getLaneX(newLane, canvas.width);
            vehicle.lastLaneChange = Date.now();
          }
        }

        // Smooth lane transition
        vehicle.x += (vehicle.targetX - vehicle.x) * 0.1;
        
        const config = VEHICLE_CONFIGS[vehicle.type];
        
        // Draw vehicle with enhanced graphics
        ctx.save();
        ctx.translate(vehicle.x, vehicle.y);
        
        // Shadow
        ctx.fillStyle = "rgba(0,0,0,0.4)";
        ctx.beginPath();
        ctx.ellipse(0, vehicle.height - 5, vehicle.width/2 + 5, 8, 0, 0, Math.PI * 2);
        ctx.fill();

        // Reflection at high speed
        if (speedRef.current > 80) {
          ctx.globalAlpha = 0.3;
          ctx.fillStyle = "#FFF";
          ctx.fillRect(-vehicle.width/2 - 3, 3, vehicle.width + 6, vehicle.height - 10);
          ctx.globalAlpha = 1;
        }

        // Vehicle body
        ctx.fillStyle = vehicle.color;
        
        // Draw based on type
        const drawVehicle = () => {
          switch (vehicle.type) {
            case "car":
              ctx.beginPath();
              ctx.roundRect(-vehicle.width/2, 0, vehicle.width, vehicle.height, 8);
              ctx.fill();
              // Windows
              ctx.fillStyle = isNight ? "#1a1a3a" : "#87CEEB";
              ctx.fillRect(-vehicle.width/2 + 6, 8, vehicle.width - 12, 25);
              ctx.fillRect(-vehicle.width/2 + 10, 50, vehicle.width - 20, 25);
              break;
            case "bus":
              ctx.beginPath();
              ctx.roundRect(-vehicle.width/2, 0, vehicle.width, vehicle.height, 6);
              ctx.fill();
              ctx.fillStyle = isNight ? "#1a1a3a" : "#87CEEB";
              for (let i = 0; i < 3; i++) {
                ctx.fillRect(-vehicle.width/2 + 6, 15 + i * 35, vehicle.width - 12, 25);
              }
              break;
            case "truck":
              ctx.beginPath();
              ctx.roundRect(-vehicle.width/2, 0, vehicle.width, 45, 6);
              ctx.fill();
              ctx.fillStyle = isNight ? "#1a1a3a" : "#87CEEB";
              ctx.fillRect(-vehicle.width/2 + 6, 8, vehicle.width - 12, 25);
              ctx.fillStyle = "#DDD";
              ctx.fillRect(-vehicle.width/2 + 3, 50, vehicle.width - 6, vehicle.height - 55);
              break;
            case "auto":
              ctx.beginPath();
              ctx.roundRect(-vehicle.width/2, 10, vehicle.width, vehicle.height - 20, 15);
              ctx.fill();
              ctx.fillStyle = isNight ? "#1a1a3a" : "#87CEEB";
              ctx.fillRect(-vehicle.width/2 + 8, 18, vehicle.width - 16, 15);
              break;
            case "motorcycle":
              ctx.beginPath();
              ctx.roundRect(-vehicle.width/2 + 3, 20, vehicle.width - 6, 30, 5);
              ctx.fill();
              ctx.fillStyle = "#FF6347";
              ctx.beginPath();
              ctx.arc(0, 10, 10, 0, Math.PI * 2);
              ctx.fill();
              break;
            case "van":
              ctx.beginPath();
              ctx.roundRect(-vehicle.width/2, 0, vehicle.width, vehicle.height, 8);
              ctx.fill();
              ctx.fillStyle = isNight ? "#1a1a3a" : "#87CEEB";
              ctx.beginPath();
              ctx.roundRect(-vehicle.width/2 + 6, 12, vehicle.width - 12, 30, 4);
              ctx.fill();
              break;
          }
        };
        
        drawVehicle();

        // Wheels
        ctx.fillStyle = "#222";
        const wheelSize = vehicle.type === "motorcycle" ? 6 : 8;
        const wheelY1 = vehicle.type === "auto" ? 25 : 20;
        const wheelY2 = vehicle.type === "auto" ? 55 : vehicle.height - 20;
        
        if (vehicle.type === "motorcycle") {
          ctx.beginPath();
          ctx.arc(-vehicle.width/2, 45, 10, 0, Math.PI * 2);
          ctx.arc(vehicle.width/2, 45, 10, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillRect(-vehicle.width/2 - 3, wheelY1, wheelSize, 15);
          ctx.fillRect(vehicle.width/2 - 5, wheelY1, wheelSize, 15);
          ctx.fillRect(-vehicle.width/2 - 3, wheelY2, wheelSize, 15);
          ctx.fillRect(vehicle.width/2 - 5, wheelY2, wheelSize, 15);
        }

        // Headlights/Taillights
        if (isNight || vehicle.y > canvas.height * 0.3) {
          ctx.globalAlpha = 0.6;
          ctx.fillStyle = "#FFFF00";
          ctx.beginPath();
          ctx.moveTo(-vehicle.width/2 + 8, 3);
          ctx.lineTo(-vehicle.width - 10, -40);
          ctx.lineTo(vehicle.width/4, -40);
          ctx.fill();
          ctx.globalAlpha = 1;
        }
        
        ctx.fillStyle = "#FF0000";
        ctx.beginPath();
        ctx.roundRect(-vehicle.width/2 + 5, vehicle.height - 4, 12, 4, 2);
        ctx.roundRect(vehicle.width/2 - 17, vehicle.height - 4, 12, 4, 2);
        ctx.fill();

        ctx.restore();

        // Collision detection
        const playerRect = {
          x: playerXRef.current - PLAYER_WIDTH / 2,
          y: canvas.height - 120,
          width: PLAYER_WIDTH,
          height: PLAYER_HEIGHT,
        };
        
        const vehicleRect = {
          x: vehicle.x - vehicle.width / 2,
          y: vehicle.y,
          width: vehicle.width,
          height: vehicle.height,
        };

        if (
          playerRect.x < vehicleRect.x + vehicleRect.width &&
          playerRect.x + playerRect.width > vehicleRect.x &&
          playerRect.y < vehicleRect.y + vehicleRect.height &&
          playerRect.y + playerRect.height > vehicleRect.y
        ) {
          endGame();
          return false;
        }

        // Near miss detection
        const dist = Math.sqrt(
          Math.pow(playerRect.x - vehicle.x, 2) + Math.pow(playerRect.y - vehicle.y, 2)
        );
        
        if (dist < 70 && !nearMissScoresRef.current.has(vehicle.id)) {
          nearMissScoresRef.current.add(vehicle.id);
          const bonus = 50 * difficultyRef.current;
          scoreRef.current += bonus;
          setScore(scoreRef.current);
          addCombo("nearMiss");
          showCelebration(`Near Miss! +${bonus}`, "💨", "#FF69B4");
        }

        // Overtake detection
        const playerLane = Math.floor((playerXRef.current - roadLeft) / laneWidth);
        if (vehicle.lane === playerLane &&
            vehicle.y > canvas.height - 100 && 
            !overtakenVehiclesRef.current.has(vehicle.id)) {
          overtakenVehiclesRef.current.add(vehicle.id);
          const bonus = 20 * difficultyRef.current;
          scoreRef.current += bonus;
          setScore(scoreRef.current);
          addCombo("overtake");
          playSound("overtake");
        }

        return vehicle.y < canvas.height + 150;
      });

      // Spawn traffic - increased density
      const spawnRate = Math.min(0.04 + difficultyRef.current * 0.01, 0.1);
      if (Math.random() < spawnRate) {
        spawnTraffic(canvas.width, canvas.height);
      }

      // Draw player car with enhanced graphics
      ctx.save();
      ctx.translate(playerXRef.current, canvas.height - 120);
      
      // Speed blur effect
      if (speedRef.current > 100) {
        const blurAlpha = Math.min((speedRef.current - 100) / 100, 0.5);
        ctx.globalAlpha = blurAlpha;
        for (let i = 0; i < 3; i++) {
          ctx.fillStyle = "#FF6666";
          ctx.fillRect(-PLAYER_WIDTH/2 - i * 3, i * 3, PLAYER_WIDTH, PLAYER_HEIGHT);
        }
        ctx.globalAlpha = 1;
      }
      
      // Shadow
      ctx.fillStyle = "rgba(0,0,0,0.5)";
      ctx.beginPath();
      ctx.ellipse(5, PLAYER_HEIGHT - 3, PLAYER_WIDTH/2 + 8, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      
      // Car body with gradient
      const carGradient = ctx.createLinearGradient(0, 0, 0, PLAYER_HEIGHT);
      carGradient.addColorStop(0, isNitroActive ? "#FFD700" : "#FF6B6B");
      carGradient.addColorStop(1, isNitroActive ? "#FFA500" : "#E74C3C");
      ctx.fillStyle = carGradient;
      ctx.beginPath();
      ctx.roundRect(-PLAYER_WIDTH/2, 0, PLAYER_WIDTH, PLAYER_HEIGHT, 10);
      ctx.fill();
      
      // Windshield
      ctx.fillStyle = isNight ? "#1a1a3a" : "#4169E1";
      ctx.beginPath();
      ctx.roundRect(-PLAYER_WIDTH/2 + 6, 8, PLAYER_WIDTH - 12, 28, 6);
      ctx.fill();
      
      // Side windows
      ctx.fillStyle = isNight ? "#2a2a4a" : "#5B7EC2";
      ctx.fillRect(-PLAYER_WIDTH/2 + 6, 40, 8, 22);
      ctx.fillRect(PLAYER_WIDTH/2 - 14, 40, 8, 22);
      
      // Racing stripe
      ctx.fillStyle = isNitroActive ? "#FF0000" : "#333";
      ctx.fillRect(-4, 0, 8, PLAYER_HEIGHT);
      
      // Wheels
      ctx.fillStyle = "#111";
      ctx.fillRect(-PLAYER_WIDTH/2 - 4, 18, 10, 20);
      ctx.fillRect(PLAYER_WIDTH/2 - 6, 18, 10, 20);
      ctx.fillRect(-PLAYER_WIDTH/2 - 4, 62, 10, 20);
      ctx.fillRect(PLAYER_WIDTH/2 - 6, 62, 10, 20);
      
      // Headlights with beam
      ctx.fillStyle = "#FFFF00";
      ctx.beginPath();
      ctx.roundRect(-PLAYER_WIDTH/2 + 6, 2, 12, 6, 2);
      ctx.roundRect(PLAYER_WIDTH/2 - 18, 2, 12, 6, 2);
      ctx.fill();
      
      // Light beams
      if (isNight || speedRef.current > 30) {
        const beamAlpha = isNight ? 0.5 : 0.2;
        ctx.fillStyle = `rgba(255, 255, 200, ${beamAlpha})`;
        ctx.beginPath();
        ctx.moveTo(-PLAYER_WIDTH/2 + 12, 2);
        ctx.lineTo(-PLAYER_WIDTH/2 - 30, -60);
        ctx.lineTo(-PLAYER_WIDTH/2 + 40, -60);
        ctx.lineTo(-PLAYER_WIDTH/2 + 6, 2);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(PLAYER_WIDTH/2 - 12, 2);
        ctx.lineTo(PLAYER_WIDTH/2 + 30, -60);
        ctx.lineTo(PLAYER_WIDTH/2 - 40, -60);
        ctx.lineTo(PLAYER_WIDTH/2 - 6, 2);
        ctx.fill();
      }
      
      // Tail lights (glowing)
      ctx.fillStyle = "#FF0000";
      ctx.shadowColor = "#FF0000";
      ctx.shadowBlur = 10;
      ctx.fillRect(-PLAYER_WIDTH/2 + 6, PLAYER_HEIGHT - 4, 12, 5);
      ctx.fillRect(PLAYER_WIDTH/2 - 18, PLAYER_HEIGHT - 4, 12, 5);
      ctx.shadowBlur = 0;
      
      // Nitro glow
      if (isNitroActive) {
        ctx.shadowColor = "#FFD700";
        ctx.shadowBlur = 20;
        ctx.strokeStyle = "#FFD700";
        ctx.lineWidth = 3;
        ctx.strokeRect(-PLAYER_WIDTH/2 - 3, -3, PLAYER_WIDTH + 6, PLAYER_HEIGHT + 6);
        ctx.shadowBlur = 0;
      }
      
      ctx.restore();

      // Draw honk wave
      if (honkWave) {
        ctx.strokeStyle = `rgba(255, 215, 0, ${1 - honkWave.r / 150})`;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(honkWave.x, honkWave.y, honkWave.r, 0, Math.PI * 2);
        ctx.stroke();
        setHonkWave((w) => {
          if (!w) return null;
          return w.r < 150 ? { ...w, r: w.r + 12 } : null;
        });
      }

      // Update and draw particles
      particlesRef.current = particlesRef.current.filter((p) => {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.4;
        p.life -= deltaTime * 2.5;
        
        if (p.life > 0) {
          ctx.fillStyle = p.color;
          ctx.globalAlpha = Math.max(0, p.life);
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * p.life, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 1;
          return true;
        }
        return false;
      });

      // Update score
      if (speedRef.current > 15) {
        const speedBonus = Math.floor(speedRef.current * deltaTime * difficultyRef.current);
        scoreRef.current += speedBonus;
        setScore(scoreRef.current);
      }

      // UI Panel
      const uiX = 15;
      const uiY = 15;
      const uiWidth = 220;
      const uiHeight = 160;
      
      ctx.fillStyle = "rgba(0,0,0,0.75)";
      ctx.beginPath();
      ctx.roundRect(uiX, uiY, uiWidth, uiHeight, 12);
      ctx.fill();
      
      ctx.strokeStyle = "rgba(255,255,255,0.3)";
      ctx.lineWidth = 2;
      ctx.stroke();

      // Score
      ctx.fillStyle = "#FFF";
      ctx.font = "bold 18px Arial";
      ctx.textAlign = "left";
      ctx.fillText(`Score: ${Math.floor(scoreRef.current).toLocaleString()}`, uiX + 15, uiY + 30);
      
      // Distance
      ctx.fillStyle = "#90EE90";
      ctx.font = "16px Arial";
      ctx.fillText(`Distance: ${Math.floor(distanceRef.current)} km`, uiX + 15, uiY + 55);
      
      // Level
      ctx.fillStyle = "#FFD700";
      ctx.font = "16px Arial";
      ctx.fillText(`Level: ${difficultyRef.current}`, uiX + 15, uiY + 80);

      // Speedometer with needle
      const speedoX = uiX + uiWidth - 70;
      const speedoY = uiY + 60;
      const speedoRadius = 45;
      
      // Background
      ctx.fillStyle = "#222";
      ctx.beginPath();
      ctx.arc(speedoX, speedoY, speedoRadius, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#444";
      ctx.lineWidth = 3;
      ctx.stroke();
      
      // Speed arc
      const speedPercent = speedRef.current / MAX_SPEED;
      ctx.beginPath();
      ctx.arc(speedoX, speedoY, speedoRadius - 5, Math.PI * 0.75, Math.PI * 0.75 + (Math.PI * 1.5 * speedPercent));
      ctx.strokeStyle = speedPercent < 0.5 ? "#00FF00" : speedPercent < 0.75 ? "#FFFF00" : "#FF0000";
      ctx.lineWidth = 6;
      ctx.stroke();
      
      // Needle
      const needleAngle = Math.PI * 0.75 + (Math.PI * 1.5 * speedPercent);
      ctx.beginPath();
      ctx.moveTo(speedoX, speedoY);
      ctx.lineTo(speedoX + Math.cos(needleAngle) * (speedoRadius - 15), speedoY + Math.sin(needleAngle) * (speedoRadius - 15));
      ctx.strokeStyle = "#FFF";
      ctx.lineWidth = 3;
      ctx.stroke();
      
      // Center
      ctx.fillStyle = "#FFF";
      ctx.beginPath();
      ctx.arc(speedoX, speedoY, 5, 0, Math.PI * 2);
      ctx.fill();
      
      // Speed number
      ctx.fillStyle = "#FFF";
      ctx.font = "bold 14px Arial";
      ctx.textAlign = "center";
      ctx.fillText(`${Math.floor(speedRef.current)}`, speedoX, speedoY + 25);
      ctx.font = "10px Arial";
      ctx.fillText("km/h", speedoX, speedoY + 38);

      // Nitro bar
      ctx.fillStyle = "#333";
      ctx.fillRect(uiX + 15, uiY + 95, 120, 15);
      const nitroColor = isNitroActive ? "#FFD700" : (nitro > 20 ? "#FF00FF" : "#888");
      ctx.fillStyle = nitroColor;
      ctx.fillRect(uiX + 17, uiY + 97, (nitro / 100) * 116, 11);
      ctx.strokeStyle = "#FFF";
      ctx.lineWidth = 1;
      ctx.strokeRect(uiX + 17, uiY + 97, 116, 11);
      
      ctx.fillStyle = "#FFF";
      ctx.font = "11px Arial";
      ctx.textAlign = "left";
      ctx.fillText(`NITRO ${Math.floor(nitro)}%`, uiX + 20, uiY + 120);

      // Combo display
      if (combo.count > 1) {
        ctx.fillStyle = "rgba(255,69,0,0.9)";
        ctx.beginPath();
        ctx.arc(canvas.width/2, 60, 40, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#FFF";
        ctx.font = "bold 18px Arial";
        ctx.textAlign = "center";
        ctx.fillText(`x${combo.count}`, canvas.width/2, 55);
        ctx.font = "12px Arial";
        ctx.fillText("COMBO!", canvas.width/2, 72);
      }

      // Celebrations
      celebrations.forEach((cel, index) => {
        const y = 100 + index * 80;
        ctx.save();
        ctx.translate(canvas.width/2, y);
        
        ctx.fillStyle = cel.color;
        ctx.beginPath();
        ctx.roundRect(-120, -30, 240, 60, 15);
        ctx.fill();
        
        ctx.strokeStyle = "#FFF";
        ctx.lineWidth = 3;
        ctx.stroke();
        
        ctx.fillStyle = "#FFF";
        ctx.font = "bold 20px Arial";
        ctx.textAlign = "center";
        ctx.fillText(`${cel.emoji} ${cel.title} ${cel.emoji}`, 0, 8);
        
        ctx.restore();
      });

      ctx.restore();
      animationRef.current = requestAnimationFrame(gameLoop);
    };

    lastTimeRef.current = performance.now();
    animationRef.current = requestAnimationFrame(gameLoop);

    return () => {
      window.removeEventListener("resize", resizeCanvas);
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current);
      }
    };
  }, [gameState, touchControls, spawnTraffic, spawnEnvironment, dayNightCycle, weather, isNitroActive, nitro, honkWave, celebrations, combo, screenShake, updateEngineSound, playSound, addCombo, showCelebration, getLaneX, endGame]);

  // Render screens
  const renderScreen = () => {
    switch (gameState) {
      case "loading":
        return (
          <div className="flex flex-col items-center justify-center h-full bg-gradient-to-br from-orange-500 via-yellow-400 to-green-500">
            <div className="text-5xl font-bold text-white mb-8 drop-shadow-lg animate-pulse">
              🚗 Khushansh Car Challenge 🚗
            </div>
            <div className="w-96 h-6 bg-white/30 rounded-full overflow-hidden border-2 border-white/50">
              <div
                className="h-full bg-gradient-to-r from-white to-yellow-100 rounded-full transition-all duration-100"
                style={{ width: `${loadingProgress}%` }}
              />
            </div>
            <div className="mt-4 text-white font-bold text-xl">
              Loading... {loadingProgress}%
            </div>
            <div className="mt-8 text-white/80 text-sm text-center max-w-md">
              <p>🎮 Get ready for the ultimate Indian highway racing experience! 🎮</p>
            </div>
          </div>
        );

      case "menu":
        return (
          <div className="flex flex-col items-center justify-center h-full bg-gradient-to-br from-orange-500 via-yellow-400 to-green-500 p-4">
            <div className="text-6xl mb-4">🏎️</div>
            <div className="text-4xl md:text-5xl font-black text-white mb-2 drop-shadow-lg text-center tracking-tight">
              Khushansh Car Challenge
            </div>
            <div className="text-xl text-white/90 mb-10 text-center font-semibold">
              The Ultimate Indian Highway Racing Experience
            </div>
            
            <div className="flex flex-col gap-4 w-full max-w-sm">
              <button
                onClick={startGame}
                className="px-10 py-5 bg-white text-orange-600 font-black text-2xl rounded-full shadow-2xl hover:shadow-white/50 hover:bg-orange-50 transform hover:scale-105 active:scale-95 transition-all flex items-center justify-center gap-3"
              >
                <span>🎮</span> PLAY NOW
              </button>
              <button
                onClick={() => setGameState("highscores")}
                className="px-10 py-4 bg-white/20 text-white font-bold text-xl rounded-full shadow-lg hover:bg-white/30 transform hover:scale-105 active:scale-95 transition-all flex items-center justify-center gap-2"
              >
                <span>🏆</span> High Scores
              </button>
            </div>

            <div className="mt-10 text-white/80 text-sm text-center max-w-md space-y-1">
              <p className="font-bold">🎯 Controls:</p>
              <p>Desktop: Arrow Keys or WASD</p>
              <p>Mobile: Touch the control buttons</p>
              <p>Press H to Honk 🎺 | N for Nitro 🚀</p>
            </div>
          </div>
        );

      case "highscores":
        return (
          <div className="flex flex-col items-center justify-center h-full bg-gradient-to-br from-orange-500 via-yellow-400 to-green-500 p-4">
            <div className="text-5xl mb-2">🏆</div>
            <div className="text-4xl font-black text-white mb-8 drop-shadow-lg">
              High Scores
            </div>
            
            <div className="w-full max-w-lg bg-black/20 backdrop-blur-md rounded-2xl p-6 mb-8 border border-white/30">
              {highScores.length === 0 ? (
                <div className="text-white text-center py-8 text-lg">
                  No high scores yet! 🎮<br />
                  <span className="text-white/70 text-base">Be the first champion!</span>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-4 gap-4 text-white/70 text-sm mb-4 pb-3 border-b-2 border-white/30 font-bold">
                    <div>Rank</div>
                    <div>Score</div>
                    <div>Distance</div>
                    <div>Date</div>
                  </div>
                  {highScores.map((hs, index) => (
                    <div
                      key={index}
                      className={`grid grid-cols-4 gap-4 py-3 mb-2 rounded-lg ${
                        index === 0 
                          ? "bg-yellow-400/30 text-yellow-300 font-bold border-2 border-yellow-400/50" 
                          : index === 1 
                            ? "bg-gray-400/20 text-gray-300 border border-gray-400/30" 
                            : index === 2 
                              ? "bg-orange-400/20 text-orange-300 border border-orange-400/30"
                              : "text-white/80 hover:bg-white/5"
                      }`}
                    >
                      <div className="text-lg">
                        {index === 0 ? "🥇" : index === 1 ? "🥈" : index === 2 ? "🥉" : `#${index + 1}`}
                      </div>
                      <div>{hs.score.toLocaleString()}</div>
                      <div>{hs.distance} km</div>
                      <div className="text-sm">{hs.date}</div>
                    </div>
                  ))}
                </>
              )}
            </div>

            <button
              onClick={() => setGameState("menu")}
              className="px-8 py-3 bg-white text-orange-600 font-bold text-lg rounded-full shadow-lg hover:bg-orange-50 transform hover:scale-105 active:scale-95 transition-all"
            >
              🔙 Back to Menu
            </button>
          </div>
        );

      case "paused":
        return (
          <div className="absolute inset-0 bg-black/80 backdrop-blur-sm flex flex-col items-center justify-center z-50">
            <div className="text-5xl font-black text-white mb-2">⏸️</div>
            <div className="text-3xl font-bold text-white mb-8">Game Paused</div>
            <div className="flex flex-col gap-4">
              <button
                onClick={() => setGameState("playing")}
                className="px-8 py-3 bg-green-500 text-white font-bold text-lg rounded-full shadow-lg hover:bg-green-600 transform hover:scale-105 active:scale-95 transition-all"
              >
                ▶️ Resume
              </button>
              <button
                onClick={() => setGameState("menu")}
                className="px-8 py-3 bg-white/20 text-white font-bold text-lg rounded-full shadow-lg hover:bg-white/30 transition-all"
              >
                🚪 Quit to Menu
              </button>
            </div>
          </div>
        );

      case "gameover":
        return (
          <div className="absolute inset-0 bg-black/90 backdrop-blur-md flex flex-col items-center justify-center z-50 p-4">
            <div className="text-6xl font-black text-red-500 mb-2 animate-bounce">💥</div>
            <div className="text-4xl font-black text-red-500 mb-4">CRASH!</div>
            <div className="text-2xl text-white mb-8 font-semibold">Game Over</div>
            
            <div className="bg-gradient-to-br from-white/20 to-white/5 rounded-2xl p-8 mb-8 text-center min-w-[280px] border border-white/30 shadow-2xl">
              <div className="text-white/70 mb-2">Final Score</div>
              <div className="text-5xl font-black text-yellow-400 mb-4 drop-shadow-lg">
                {Math.floor(score).toLocaleString()}
              </div>
              <div className="text-white/70 mb-1">Distance Travelled</div>
              <div className="text-2xl font-bold text-green-400">{Math.floor(distance)} km</div>
              <div className="text-white/70 mt-4 mb-1">Level Reached</div>
              <div className="text-xl font-bold text-blue-400">Level {Math.floor(distance) + 1}</div>
              {score >= highScore && score > 0 && (
                <div className="mt-6 text-yellow-300 font-black text-xl animate-pulse">
                  🎉 NEW HIGH SCORE! 🎉
                </div>
              )}
            </div>

            <div className="flex flex-col gap-4 w-full max-w-xs">
              <button
                onClick={startGame}
                className="px-8 py-4 bg-green-500 text-white font-black text-xl rounded-full shadow-xl hover:bg-green-600 transform hover:scale-105 active:scale-95 transition-all"
              >
                🔄 Play Again
              </button>
              <button
                onClick={() => setGameState("menu")}
                className="px-8 py-3 bg-white/20 text-white font-bold text-lg rounded-full shadow-lg hover:bg-white/30 transition-all"
              >
                🏠 Main Menu
              </button>
            </div>
          </div>
        );

      case "playing":
        return (
          <>
            {/* Steering Controls - Left */}
            <div className="absolute bottom-4 left-4 flex gap-3 z-40">
              <button
                onTouchStart={() => setTouchControls((p) => ({ ...p, left: true }))}
                onTouchEnd={() => setTouchControls((p) => ({ ...p, left: false }))}
                onMouseDown={() => setTouchControls((p) => ({ ...p, left: true }))}
                onMouseUp={() => setTouchControls((p) => ({ ...p, left: false }))}
                onMouseLeave={() => setTouchControls((p) => ({ ...p, left: false }))}
                className="w-20 h-20 rounded-full bg-white/15 backdrop-blur-md border-2 border-white/50 active:bg-orange-500 active:border-orange-400 flex items-center justify-center text-4xl select-none shadow-lg transition-all active:scale-95"
              >
                ⬅️
              </button>
              <button
                onTouchStart={() => setTouchControls((p) => ({ ...p, right: true }))}
                onTouchEnd={() => setTouchControls((p) => ({ ...p, right: false }))}
                onMouseDown={() => setTouchControls((p) => ({ ...p, right: true }))}
                onMouseUp={() => setTouchControls((p) => ({ ...p, right: false }))}
                onMouseLeave={() => setTouchControls((p) => ({ ...p, right: false }))}
                className="w-20 h-20 rounded-full bg-white/15 backdrop-blur-md border-2 border-white/50 active:bg-orange-500 active:border-orange-400 flex items-center justify-center text-4xl select-none shadow-lg transition-all active:scale-95"
              >
                ➡️
              </button>
            </div>

            {/* Pedals - Right */}
            <div className="absolute bottom-4 right-4 flex flex-col gap-3 z-40">
              <button
                onTouchStart={() => setTouchControls((p) => ({ ...p, accel: true }))}
                onTouchEnd={() => setTouchControls((p) => ({ ...p, accel: false }))}
                onMouseDown={() => setTouchControls((p) => ({ ...p, accel: true }))}
                onMouseUp={() => setTouchControls((p) => ({ ...p, accel: false }))}
                onMouseLeave={() => setTouchControls((p) => ({ ...p, accel: false }))}
                className="w-20 h-20 rounded-full bg-green-500/80 backdrop-blur-md border-2 border-white/50 active:bg-green-400 active:scale-110 flex items-center justify-center text-4xl select-none shadow-lg transition-all"
              >
                ⏫
              </button>
              <button
                onTouchStart={() => setTouchControls((p) => ({ ...p, brake: true }))}
                onTouchEnd={() => setTouchControls((p) => ({ ...p, brake: false }))}
                onMouseDown={() => setTouchControls((p) => ({ ...p, brake: true }))}
                onMouseUp={() => setTouchControls((p) => ({ ...p, brake: false }))}
                onMouseLeave={() => setTouchControls((p) => ({ ...p, brake: false }))}
                className="w-20 h-20 rounded-full bg-red-500/80 backdrop-blur-md border-2 border-white/50 active:bg-red-400 active:scale-110 flex items-center justify-center text-4xl select-none shadow-lg transition-all"
              >
                ⏸️
              </button>
            </div>

            {/* Action Buttons */}
            <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex gap-4 z-40">
              <button
                onClick={triggerHonk}
                className="w-16 h-16 rounded-full bg-yellow-500/90 backdrop-blur-md border-2 border-white/50 active:bg-yellow-400 active:scale-110 flex items-center justify-center text-3xl select-none shadow-lg transition-all"
              >
                📢
              </button>
              <button
                onClick={triggerNitro}
                disabled={nitro < 20 || isNitroActive}
                className={`w-16 h-16 rounded-full backdrop-blur-md border-2 border-white/50 flex items-center justify-center text-3xl select-none transition-all ${
                  nitro >= 20 && !isNitroActive
                    ? "bg-purple-500/90 active:bg-purple-400 active:scale-110 shadow-lg shadow-purple-500/50"
                    : "bg-gray-500/50 cursor-not-allowed"
                }`}
              >
                🚀
              </button>
            </div>

            {/* Pause Button */}
            <button
              onClick={() => setGameState("paused")}
              className="absolute top-4 right-4 z-40 w-12 h-12 rounded-full bg-white/20 backdrop-blur-md border-2 border-white/50 active:bg-white/40 flex items-center justify-center text-2xl shadow-lg transition-all"
            >
              ⏸️
            </button>

            {/* Settings Toggle */}
            <button
              onClick={() => setSoundEnabled(!soundEnabled)}
              className="absolute top-4 left-16 z-40 w-10 h-10 rounded-full bg-white/20 backdrop-blur-md border-2 border-white/50 flex items-center justify-center text-xl"
            >
              {soundEnabled ? "🔊" : "🔇"}
            </button>
          </>
        );

      default:
        return null;
    }
  };

  return (
    <div className="h-screen w-screen overflow-hidden bg-black touch-none select-none">
      <canvas
        ref={canvasRef}
        className={`${gameState === "playing" ? "block" : "hidden"} w-full h-full`}
      />

      <div className={`absolute inset-0 ${gameState === "playing" ? "pointer-events-none" : ""}`}>
        {renderScreen()}
      </div>

      {gameState === "playing" && renderScreen()}
    </div>
  );
}
