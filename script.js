(function() {
    const card = document.getElementById('drifterCard');
    if (!card) return;

    // ----- state -----
    let posX = 0, posY = 0;          // current position (px)
    let velX = 0, velY = 0;          // velocity (px per frame)
    let isDragging = false;
    let dragStartX = 0, dragStartY = 0;
    let lastMoveX = 0, lastMoveY = 0;
    let lastTimestamp = 0;
    let animationFrameId = null;

    // bounds (padding from edges)
    const PADDING = 20;
    let maxX = 0, maxY = 0;

    // drifting parameters
    let activeDrift = true;           // keeps autonomous motion ON
    let driftFriction = 0.97;         // slows down drift over time (but we also add random impulses)
    let randomForceStrength = 0.38;    // gentle random acceleration to keep moving
    let maxSpeed = 12;                // max velocity magnitude

    // ---- helper: update max bounds based on card size and viewport ----
    function updateBounds() {
        const rect = card.getBoundingClientRect();
        const w = rect.width;
        const h = rect.height;
        maxX = window.innerWidth - w - PADDING;
        maxY = window.innerHeight - h - PADDING;
        // clamp current position to new bounds
        posX = Math.min(maxX, Math.max(PADDING, posX));
        posY = Math.min(maxY, Math.max(PADDING, posY));
        applyPosition();
    }

    // apply transform to card
    function applyPosition() {
        card.style.transform = `translate3d(${posX}px, ${posY}px, 0)`;
    }

    // clamp position inside viewport
    function clampPosition() {
        posX = Math.min(maxX, Math.max(PADDING, posX));
        posY = Math.min(maxY, Math.max(PADDING, posY));
    }

    // ----- autonomous "keeps moving around" logic -----
    // this adds random gentle forces over time, making the card wander naturally.
    // combined with inertia from drag, it never stays still.
    function addRandomImpulse() {
        if (!activeDrift) return;
        // random acceleration (gentle but enough to keep motion organic)
        const accelX = (Math.random() - 0.5) * randomForceStrength * 1.6;
        const accelY = (Math.random() - 0.5) * randomForceStrength * 1.6;
        velX += accelX;
        velY += accelY;

        // occasional "breeze" direction change - gives lively motion
        if (Math.random() < 0.02) {
            velX += (Math.random() - 0.5) * 1.2;
            velY += (Math.random() - 0.5) * 1.2;
        }

        // speed limit
        let spd = Math.hypot(velX, velY);
        if (spd > maxSpeed) {
            velX = (velX / spd) * maxSpeed;
            velY = (velY / spd) * maxSpeed;
        }
        // avoid micro-jitter when speed is extremely low: add a tiny push
        if (Math.abs(velX) < 0.12 && Math.abs(velY) < 0.12 && !isDragging) {
            velX += (Math.random() - 0.5) * 0.5;
            velY += (Math.random() - 0.5) * 0.5;
        }
    }

    // update physics + bounds & collision bounce (soft)
    function updatePhysics() {
        if (isDragging) return; // while dragging, no autonomous update

        // apply friction (makes drift eventually slow but random forces keep it alive)
        velX *= driftFriction;
        velY *= driftFriction;

        // add random wandering forces
        addRandomImpulse();

        // integrate velocity
        posX += velX;
        posY += velY;

        // --- edge collision with bounce + energy retention (so it bouncily drifts) ---
        let bounced = false;
        if (posX < PADDING) {
            posX = PADDING;
            velX = -velX * 0.85;
            bounced = true;
        }
        if (posX > maxX) {
            posX = maxX;
            velX = -velX * 0.85;
            bounced = true;
        }
        if (posY < PADDING) {
            posY = PADDING;
            velY = -velY * 0.85;
            bounced = true;
        }
        if (posY > maxY) {
            posY = maxY;
            velY = -velY * 0.85;
            bounced = true;
        }

        // tiny extra random after bounce for playful motion
        if (bounced && Math.random() < 0.3) {
            velX += (Math.random() - 0.5) * 0.8;
            velY += (Math.random() - 0.5) * 0.8;
            let spd = Math.hypot(velX, velY);
            if (spd > maxSpeed * 1.1) {
                velX = (velX / spd) * maxSpeed;
                velY = (velY / spd) * maxSpeed;
            }
        }

        clampPosition();
        applyPosition();
    }

    // Animation loop: updates physics continuously (keeps drifting)
    function animationLoop() {
        if (!isDragging) {
            updatePhysics();
        }
        animationFrameId = requestAnimationFrame(animationLoop);
    }

    // ---- TOUCH / MOBILE DRAG HANDLING (with velocity tracking for inertia) ----
    let lastDragX = 0, lastDragY = 0;
    let dragVelX = 0, dragVelY = 0;
    let dragTime = 0;

    function getClientPos(e) {
        let clientX, clientY;
        if (e.touches) {
            // touch event
            clientX = e.touches[0].clientX;
            clientY = e.touches[0].clientY;
        } else {
            clientX = e.clientX;
            clientY = e.clientY;
        }
        return { clientX, clientY };
    }

    function onDragStart(e) {
        e.preventDefault();
        if (isDragging) return;
        
        const { clientX, clientY } = getClientPos(e);
        isDragging = true;
        // store start position relative to current card pos
        dragStartX = clientX - posX;
        dragStartY = clientY - posY;
        
        // reset velocity storage for inertia capture
        lastMoveX = clientX;
        lastMoveY = clientY;
        lastTimestamp = performance.now();
        dragVelX = 0;
        dragVelY = 0;
        
        // also store last drag positions for smooth velocity
        lastDragX = clientX;
        lastDragY = clientY;
        dragTime = lastTimestamp;
        
        card.style.cursor = 'grabbing';
        card.style.transition = 'none';
    }

    function onDragMove(e) {
        if (!isDragging) return;
        e.preventDefault();
        
        const { clientX, clientY } = getClientPos(e);
        let newX = clientX - dragStartX;
        let newY = clientY - dragStartY;
        
        // clamp during drag to avoid offscreen
        newX = Math.min(maxX, Math.max(PADDING, newX));
        newY = Math.min(maxY, Math.max(PADDING, newY));
        
        // compute instant velocity (for inertia after release)
        const now = performance.now();
        let dt = Math.max(8, Math.min(60, now - lastTimestamp));
        if (dt > 5) {
            let instantVX = (newX - posX) / dt;
            let instantVY = (newY - posY) / dt;
            // smooth velocity estimation
            dragVelX = dragVelX * 0.6 + instantVX * 0.4;
            dragVelY = dragVelY * 0.6 + instantVY * 0.4;
            
            lastTimestamp = now;
            lastMoveX = clientX;
            lastMoveY = clientY;
        }
        
        posX = newX;
        posY = newY;
        applyPosition();
        
        // also update drag reference slightly to prevent jumps
        dragStartX = clientX - posX;
        dragStartY = clientY - posY;
    }

    function onDragEnd(e) {
        if (!isDragging) return;
        isDragging = false;
        card.style.cursor = 'grab';
        
        // apply inertia based on recorded drag velocity
        // limit max inertia to maxSpeed * 1.5 for nice drift
        let inertiaX = Math.min(maxSpeed * 1.4, Math.max(-maxSpeed * 1.4, dragVelX * 1.2));
        let inertiaY = Math.min(maxSpeed * 1.4, Math.max(-maxSpeed * 1.4, dragVelY * 1.2));
        
        // only apply if meaningful
        if (Math.abs(inertiaX) > 0.05 || Math.abs(inertiaY) > 0.05) {
            velX = inertiaX;
            velY = inertiaY;
        } else {
            // if drag ended softly, keep existing velocity or give a tiny random nudge
            if (Math.hypot(velX, velY) < 0.3) {
                velX += (Math.random() - 0.5) * 0.9;
                velY += (Math.random() - 0.5) * 0.9;
            }
        }
        
        // ensure min speed after drag sometimes to avoid dead stop
        if (Math.hypot(velX, velY) < 0.4) {
            velX += (Math.random() - 0.5) * 0.8;
            velY += (Math.random() - 0.5) * 0.8;
        }
        
        // clamp max velocity
        let spd = Math.hypot(velX, velY);
        if (spd > maxSpeed * 1.2) {
            velX = (velX / spd) * maxSpeed;
            velY = (velY / spd) * maxSpeed;
        }
        
        dragVelX = 0;
        dragVelY = 0;
    }

    // ---- window resize handling ----
    function handleResize() {
        updateBounds();
        clampPosition();
        applyPosition();
        // also recalc max speeds maybe unchanged
    }

    // ----- Setup all event listeners (touch + mouse for dev tools) -----
    function initEvents() {
        // Touch events (mobile primary)
        card.addEventListener('touchstart', onDragStart, { passive: false });
        window.addEventListener('touchmove', onDragMove, { passive: false });
        window.addEventListener('touchend', onDragEnd);
        window.addEventListener('touchcancel', onDragEnd);
        
        // Mouse events (for testing on desktop + some hybrid)
        card.addEventListener('mousedown', onDragStart);
        window.addEventListener('mousemove', (e) => {
            if (isDragging) onDragMove(e);
        });
        window.addEventListener('mouseup', onDragEnd);
        
        // prevent default drag on images etc inside card
        card.ondragstart = (e) => e.preventDefault();
    }

    // ---- START everything ----
    function init() {
        // get initial position: set random start so it's not static
        const initLeft = Math.random() * (window.innerWidth - 280) + 20;
        const initTop = Math.random() * (window.innerHeight - 300) + 30;
        posX = Math.min(window.innerWidth - 100, Math.max(20, initLeft));
        posY = Math.min(window.innerHeight - 150, Math.max(20, initTop));
        
        updateBounds();
        applyPosition();
        
        // set a random initial gentle drift direction
        velX = (Math.random() - 0.5) * 2.2;
        velY = (Math.random() - 0.5) * 2.2;
        
        initEvents();
        window.addEventListener('resize', handleResize);
        
        // launch animation loop (continuous physics & drift)
        animationFrameId = requestAnimationFrame(animationLoop);
        
        // small periodic extra random force aside from physics loop
        setInterval(() => {
            if (!isDragging && activeDrift) {
                // add occasional micro drift change, keep alive even if friction too high
                if (Math.hypot(velX, velY) < 0.6) {
                    velX += (Math.random() - 0.5) * 1.0;
                    velY += (Math.random() - 0.5) * 1.0;
                    let sp = Math.hypot(velX, velY);
                    if (sp > maxSpeed) {
                        velX = (velX / sp) * maxSpeed;
                        velY = (velY / sp) * maxSpeed;
                    }
                }
            }
        }, 800);
    }
    
    init();
})();
