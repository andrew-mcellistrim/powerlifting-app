const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static(__dirname + '/public'));

// Track decisions and submission state
let decisions = { left: [], center: [], right: [] };
let submitted = { left: false, center: false, right: false };

// Timer variables
let timer = 60;
let timerInterval = null;
let paused = false;

function formatTime(seconds) {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

// Single connection handler
io.on('connection', (socket) => {
  console.log('a user connected');

  // Send current state to new connections
  socket.emit('timer', formatTime(timer));
  socket.emit('decision', { decisions, submitted });

  // Referee makes a decision
  socket.on('decision', ({ ref, decision }) => {
    if (!decisions[ref]) decisions[ref] = [];
    if (!decisions[ref].includes(decision)) {
      decisions[ref].push(decision);
    }
    submitted[ref] = true;

    // Pause clock on first decision
    paused = true;

    io.emit('decision', { ref, decisions: decisions[ref], submitted });
  });

  // Toggle off a decision
  socket.on('decision-undo', ({ ref, decision }) => {
    if (decisions[ref]) {
      decisions[ref] = decisions[ref].filter(d => d !== decision);
      if (decisions[ref].length === 0) submitted[ref] = false;
    }
    io.emit('decision', { ref, decisions: decisions[ref], submitted });
  });

  // Start/restart the timer
  socket.on('start-clock', () => {
    clearInterval(timerInterval);
    timer = 60;
    paused = false;
    io.emit('start-clock');
    io.emit('timer', formatTime(timer));

    timerInterval = setInterval(() => {
      if (!paused) {
        if (timer > 0) {
          timer--;
          io.emit('timer', formatTime(timer));
        } else {
          clearInterval(timerInterval);
          io.emit('timer', "0:00");
        }
      }
    }, 1000);
  });

  // Reset the timer
  socket.on('reset-clock', () => {
    clearInterval(timerInterval);
    timer = 60;
    paused = false;

    // Reset all decisions and submission state
    decisions = { left: [], center: [], right: [] };
    submitted = { left: false, center: false, right: false };

    io.emit('reset-clock');
    io.emit('timer', formatTime(timer));
    io.emit('reset-decisions');
    // Send updated empty state
    io.emit('decision', { decisions, submitted });
  });

  // Handle reset decisions separately if needed
  socket.on('reset-decisions', () => {
    decisions = { left: [], center: [], right: [] };
    submitted = { left: false, center: false, right: false };
    io.emit('reset-decisions');
    io.emit('decision', { decisions, submitted });
  });

  // Optional: Add pause/resume functionality
  socket.on('pause-clock', () => {
    paused = true;
    io.emit('pause-clock');
  });

  socket.on('resume-clock', () => {
    paused = false;
    io.emit('resume-clock');
  });

  socket.on('disconnect', () => {
    console.log('user disconnected');
  });
});

server.listen(3000, () => {
  console.log('Server running on http://localhost:3000');
});