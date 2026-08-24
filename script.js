/* =========================================================================
   RUBIK'S CUBE - Mobile Layer Twist & Full 3D Rotation Fix
   ========================================================================= */

(function () {
    "use strict";

    // ---- Cube geometry (px) -------------------------------------------------
    var CUBIE = 66;
    var GAP = 1;
    var STEP = CUBIE + GAP;

    // ---- DOM references -----------------------------------------------------
    var sceneEl = document.querySelector(".scene");
    var cubeWrapEl = document.getElementById("cubeWrap");
    var cubeEl = document.getElementById("cube");
    var hintText = document.getElementById("hintText");
    var solvedBadge = document.getElementById("solvedBadge");

    // ---- Move definitions ----------------------------------------------------
    var DEG = Math.PI / 180;
    var MOVES = {
        R: { axis: "x", layer: 1, angle: -90 * DEG },
        "R'": { axis: "x", layer: 1, angle: 90 * DEG },
        L: { axis: "x", layer: -1, angle: 90 * DEG },
        "L'": { axis: "x", layer: -1, angle: -90 * DEG },
        U: { axis: "y", layer: -1, angle: -90 * DEG },
        "U'": { axis: "y", layer: -1, angle: 90 * DEG },
        D: { axis: "y", layer: 1, angle: 90 * DEG },
        "D'": { axis: "y", layer: 1, angle: -90 * DEG },
        F: { axis: "z", layer: 1, angle: 90 * DEG },
        "F'": { axis: "z", layer: 1, angle: -90 * DEG },
        B: { axis: "z", layer: -1, angle: 90 * DEG },
        "B'": { axis: "z", layer: -1, angle: -90 * DEG }
    };
    var MOVE_NAMES = Object.keys(MOVES);

    function inverse(m) {
        return { axis: m.axis, layer: m.layer, angle: -m.angle };
    }

    function sameTurn(a, b) {
        return a.axis === b.axis && a.layer === b.layer && a.angle === -b.angle;
    }

    var SCRAMBLE_PATTERNS = [
        ["R", "U'", "F", "L'", "D", "B'", "U"],
        ["L'", "F'", "R", "U'", "B'", "D", "F"],
        ["U", "R'", "B", "L'", "F'", "D'", "R"],
        ["F'", "D", "U'", "B", "R'", "L", "F"],
        ["B", "U'", "L'", "F", "D'", "R'", "B'"],
        ["D'", "R", "F'", "U'", "B'", "L'", "D"]
    ];

    function randomScramble() {
        var seq = SCRAMBLE_PATTERNS[Math.floor(Math.random() * SCRAMBLE_PATTERNS.length)];
        return seq.map(function (n) { return MOVES[n]; });
    }

    // ---- 3D math helpers -----------------------------------------------------
    function rotMat(axis, ang) {
        var c = Math.cos(ang), s = Math.sin(ang);
        if (axis === "x") return [[1, 0, 0], [0, c, -s], [0, s, c]];
        if (axis === "y") return [[c, 0, s], [0, 1, 0], [-s, 0, c]];
        return [[c, -s, 0], [s, c, 0], [0, 0, 1]];
    }

    function matMul(A, B) {
        var r = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
        for (var i = 0; i < 3; i++)
            for (var j = 0; j < 3; j++)
                for (var k = 0; k < 3; k++) r[i][j] += A[i][k] * B[k][j];
        return r;
    }

    function vecMul(A, v) {
        return [
            A[0][0] * v[0] + A[0][1] * v[1] + A[0][2] * v[2],
            A[1][0] * v[0] + A[1][1] * v[1] + A[1][2] * v[2],
            A[2][0] * v[0] + A[2][1] * v[1] + A[2][2] * v[2]
        ];
    }

    function cross3(a, b) {
        return [
            a[1] * b[2] - a[2] * b[1],
            a[2] * b[0] - a[0] * b[2],
            a[0] * b[1] - a[1] * b[0]
        ];
    }

    function axisIdx(a) { return a === "x" ? 0 : a === "y" ? 1 : 2; }
    function axisName(i) { return i === 0 ? "x" : i === 1 ? "y" : "z"; }

    // ---- Build cubies --------------------------------------------------------
    var cubies = [];
    var STICKERS = ["front", "back", "right", "left", "top", "bottom"];

    function faceGrid(f, x, y, z) {
        if (f === "front") return { gi: x + 1, gj: y + 1 };
        if (f === "back") return { gi: 1 - x, gj: y + 1 };
        if (f === "right") return { gi: 1 - z, gj: y + 1 };
        if (f === "left") return { gi: z + 1, gj: y + 1 };
        if (f === "top") return { gi: x + 1, gj: z + 1 };
        return { gi: x + 1, gj: 1 - z };
    }

    function buildCubies() {
        for (var x = -1; x <= 1; x++) {
            for (var y = -1; y <= 1; y++) {
                for (var z = -1; z <= 1; z++) {
                    var c = {
                        pos: [x, y, z],
                        rot: [[1, 0, 0], [0, 1, 0], [0, 0, 1]],
                        el: document.createElement("div")
                    };
                    c.basePos = [x, y, z];
                    c.baseRot = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
                    c.el.className = "cubie";
                    STICKERS.forEach(function (f) {
                        var s = document.createElement("div");
                        s.className = "sticker " + f;
                        s.style.backgroundSize = "300% 300%";
                        var g = faceGrid(f, x, y, z);
                        s.style.backgroundPosition = (g.gi * 50) + "% " + (g.gj * 50) + "%";
                        c.el.appendChild(s);
                    });
                    c.el.__data = c;
                    cubeEl.appendChild(c.el);
                    cubies.push(c);
                }
            }
        }
    }

    // ---- Rendering -----------------------------------------------------------
    function matrix3dString(R, pos) {
        var tx = pos[0] * STEP, ty = pos[1] * STEP, tz = pos[2] * STEP;
        return "matrix3d(" +
            R[0][0] + "," + R[1][0] + "," + R[2][0] + ",0," +
            R[0][1] + "," + R[1][1] + "," + R[2][1] + ",0," +
            R[0][2] + "," + R[1][2] + "," + R[2][2] + ",0," +
            tx + "," + ty + "," + tz + ",1)";
    }

    function renderPartial(move, angle) {
        var idx = axisIdx(move.axis);
        var M = rotMat(move.axis, angle);
        var layer = move.layer;
        var len = cubies.length;
        for (var i = 0; i < len; i++) {
            var c = cubies[i];
            if (Math.round(c.pos[idx]) === layer) {
                c.el.style.transform = matrix3dString(matMul(M, c.rot), vecMul(M, c.pos));
                if (!c.el.classList.contains("animating")) {
                    c.el.classList.add("animating");
                }
            }
        }
    }

    function render() {
        var len = cubies.length;
        for (var i = 0; i < len; i++) {
            var c = cubies[i];
            c.el.style.transform = matrix3dString(c.rot, c.pos);
            if (c.el.classList.contains("animating")) {
                c.el.classList.remove("animating");
            }
        }
    }

    function commitMove(move) {
        var idx = axisIdx(move.axis);
        var M = rotMat(move.axis, move.angle);
        cubies.forEach(function (c) {
            if (Math.round(c.pos[idx]) === move.layer) {
                c.rot = matMul(M, c.rot);
                c.pos = vecMul(M, c.pos);
            }
        });
        snapToGrid();
        render();
    }

    function snapToGrid() {
        cubies.forEach(function (c) {
            for (var i = 0; i < 3; i++) {
                for (var j = 0; j < 3; j++) {
                    c.rot[i][j] = Math.round(c.rot[i][j]);
                }
            }
            c.pos[0] = Math.round(c.pos[0]);
            c.pos[1] = Math.round(c.pos[1]);
            c.pos[2] = Math.round(c.pos[2]);
        });
    }

    // ---- Smooth Animations --------------------------------------------------
    var busy = false;
    var DURATION = 220;

    function animateMove(move) {
        return new Promise(function (resolve) {
            var start = performance.now();
            function frame(now) {
                var t = Math.min(1, (now - start) / DURATION);
                var eased = t * t * (3 - 2 * t);
                renderPartial(move, move.angle * eased);
                if (t < 1) {
                    requestAnimationFrame(frame);
                } else {
                    commitMove(move);
                    resolve();
                }
            }
            requestAnimationFrame(frame);
        });
    }

    // ---- History / Hints ----------------------------------------------------
    var history = [];
    var scrambleSeq = [];
    var solveDone = 0;

    function updateHistory(move) {
        if (history.length && sameTurn(move, history[history.length - 1])) {
            history.pop();
        } else {
            history.push(move);
        }
        updateHints();
    }

    var solveMovesEl = document.getElementById("solveMoves");

    // The solve buttons always come from the fixed scramble sequence,
    // never from the user's manual moves, so wrong moves never add buttons.
    function updateSolveButtons() {
        solveMovesEl.innerHTML = "";
        for (var i = scrambleSeq.length - 1 - solveDone; i >= 0; i--) {
            var name = moveName(inverse(scrambleSeq[i]));
            (function (n) {
                var b = document.createElement("button");
                b.className = "move";
                b.textContent = n;
                b.addEventListener("click", function () { doSolveStep(n); });
                solveMovesEl.appendChild(b);
            })(name);
        }
    }

    // Snap the cube back to the state described by the remaining scramble,
    // dropping any wrong manual moves the user made in between.
    function restoreToScrambleProgress() {
        cubies.forEach(function (c) {
            c.pos = c.basePos.slice();
            c.rot = c.baseRot.map(function (row) { return row.slice(); });
        });
        history = [];
        for (var i = 0; i < scrambleSeq.length - solveDone; i++) {
            commitMove(scrambleSeq[i]);
            history.push(scrambleSeq[i]);
        }
        render();
    }

    function updateHints() {
        updateSolveButtons();
        if (history.length === 0) {
            hintText.textContent = "";
            solvedBadge.style.display = "inline-block";
        } else {
            hintText.textContent = "Moves remaining: " + history.length;
            solvedBadge.style.display = "none";
        }
    }

    function moveName(m) {
        for (var i = 0; i < MOVE_NAMES.length; i++) {
            var k = MOVE_NAMES[i];
            if (MOVES[k].axis === m.axis && MOVES[k].layer === m.layer &&
                Math.abs(MOVES[k].angle - m.angle) < 0.001) return k;
        }
        return "?";
    }

    // Called when a solve button is clicked: snap back to the scramble
    // state first, then apply that one solve step.
    async function doSolveStep(name) {
        if (busy) return;
        busy = true;
        restoreToScrambleProgress();
        var m = MOVES[name];
        await animateMove(m);
        solveDone++;
        history.pop();
        busy = false;
        updateHints();
    }

    async function solve() {
        if (busy) return;
        busy = true;
        while (history.length) {
            var m = inverse(history[history.length - 1]);
            await animateMove(m);
            history.pop();
            updateHints();
        }
        hintText.textContent = "";
        solvedBadge.style.display = "inline-block";
        busy = false;
    }

    function resetToSolved() {
        cubies.forEach(function (c) {
            c.pos = c.basePos.slice();
            c.rot = c.baseRot.map(function (row) { return row.slice(); });
        });
        history = [];
        scrambleSeq = [];
        solveDone = 0;
        render();
    }

    async function scramble() {
        if (busy) return;
        busy = true;
        resetToSolved();
        scrambleSeq = randomScramble();
        updateHints();
        for (var i = 0; i < scrambleSeq.length; i++) {
            await animateMove(scrambleSeq[i]);
            history.push(scrambleSeq[i]);
        }
        busy = false;
        updateHints();
    }

    function resetCube() {
        // Reset the whole cube view back to its default orientation
        viewRx = DEFAULT_VIEW_RX;
        viewRy = DEFAULT_VIEW_RY;
        applyView();
    }

    // ---- View Rotation (Whole Cube) -----------------------------------------
    var DEFAULT_VIEW_RX = -25, DEFAULT_VIEW_RY = 35;
    var viewRx = DEFAULT_VIEW_RX, viewRy = DEFAULT_VIEW_RY;

    function applyView() {
        cubeWrapEl.style.transform = "rotateX(" + viewRx + "deg) rotateY(" + viewRy + "deg)";
    }

    function touchBoost() {
        var w = Math.min(window.innerWidth, window.innerHeight);
        return Math.max(1, 480 / Math.max(300, w));
    }

    // ---- Layer Twist Math ---------------------------------------------------
    var twist = null;
    var SENSITIVITY = 1.6;
    var LOCK_THRESHOLD = 5;

    var FACE_AXES = {
        front: { n: [0, 0, 1], a: [1, 0, 0], b: [0, 1, 0] },
        back: { n: [0, 0, -1], a: [1, 0, 0], b: [0, 1, 0] },
        right: { n: [1, 0, 0], a: [0, 0, 1], b: [0, 1, 0] },
        left: { n: [-1, 0, 0], a: [0, 0, 1], b: [0, 1, 0] },
        top: { n: [0, 1, 0], a: [1, 0, 0], b: [0, 0, 1] },
        bottom: { n: [0, -1, 0], a: [1, 0, 0], b: [0, 0, 1] }
    };

    function startTwist(cubie, face, e) {
        if (busy) return;
        var V = matMul(rotMat("x", viewRx * DEG), rotMat("y", viewRy * DEG));
        var vp = vecMul(V, cubie.pos);

        var fa = FACE_AXES[face] || FACE_AXES.front;
        var axisA = vecMul(cubie.rot, fa.a);
        var axisB = vecMul(cubie.rot, fa.b);

        twist = {
            cubie: cubie,
            V: V,
            vp: vp,
            axisA: axisA,
            axisB: axisB,
            startX: e.clientX,
            startY: e.clientY,
            totalX: 0,
            totalY: 0,
            angleDeg: 0,
            rotIdx: null,
            axisWorld: null,
            layer: null,
            locked: false
        };
    }

    function moveTwist(e) {
        if (!twist) return;
        twist.totalX = e.clientX - twist.startX;
        twist.totalY = e.clientY - twist.startY;
        var dx = twist.totalX, dy = twist.totalY;

        if (!twist.locked) {
            if (Math.abs(dx) < LOCK_THRESHOLD && Math.abs(dy) < LOCK_THRESHOLD) return;

            var pA = vecMul(twist.V, twist.axisA);
            var pB = vecMul(twist.V, twist.axisB);
            var lenA = Math.sqrt(pA[0] * pA[0] + pA[1] * pA[1]);
            var lenB = Math.sqrt(pB[0] * pB[0] + pB[1] * pB[1]);
            var nAx = lenA > 1e-4 ? pA[0] / lenA : 0, nAy = lenA > 1e-4 ? pA[1] / lenA : 0;
            var nBx = lenB > 1e-4 ? pB[0] / lenB : 0, nBy = lenB > 1e-4 ? pB[1] / lenB : 0;
            var scoreA = Math.abs(dx * nAx + dy * nAy);
            var scoreB = Math.abs(dx * nBx + dy * nBy);

            var rotAxisVec = (scoreA >= scoreB) ? twist.axisB : twist.axisA;
            var ai = Math.abs(rotAxisVec[0]) > 0.5 ? 0 : (Math.abs(rotAxisVec[1]) > 0.5 ? 1 : 2);
            twist.rotIdx = ai;
            twist.axisWorld = [ai === 0 ? 1 : 0, ai === 1 ? 1 : 0, ai === 2 ? 1 : 0];
            twist.layer = Math.round(twist.cubie.pos[ai]);
            twist.locked = true;
        }

        var axisV2 = vecMul(twist.V, twist.axisWorld);
        var tan3 = cross3(axisV2, twist.vp);
        var tanLen = Math.sqrt(tan3[0] * tan3[0] + tan3[1] * tan3[1]);
        if (tanLen < 1e-4) {
            render();
            return;
        }
        var tx = tan3[0] / tanLen, ty = tan3[1] / tanLen;
        twist.angleDeg = (dx * tx + dy * ty) * SENSITIVITY * touchBoost();

        renderPartial({ axis: axisName(twist.rotIdx), layer: twist.layer }, twist.angleDeg * DEG);
    }

    function endTwist() {
        if (!twist) return;
        if (twist.locked) {
            var snapped = Math.round(twist.angleDeg / 90) * 90;
            if (Math.abs(snapped) >= 40) {
                var move = {
                    axis: axisName(twist.rotIdx),
                    layer: twist.layer,
                    angle: snapped * DEG
                };
                handleManualMove(move);
            } else {
                render();
            }
        } else {
            render();
        }
        twist = null;
    }

    // A manual twist: update the counter always, but only count it as a
    // solved step (and shrink the button series) if it undoes the next
    // remaining scramble move.
    function handleManualMove(move) {
        commitMove(move);
        updateHistory(move);
        var lastIdx = scrambleSeq.length - 1 - solveDone;
        if (lastIdx >= 0 && sameTurn(move, scrambleSeq[lastIdx])) {
            solveDone++;
            updateHints();
        }
    }

    // ---- Event Wiring (Global Scene Touch Handling) --------------------------
    var viewDrag = null;

    function handleStart(e) {
        if (busy) return;
        if (e.type === "touchstart" && e.touches.length > 1) return;

        var clientX = e.clientX || (e.touches && e.touches[0].clientX);
        var clientY = e.clientY || (e.touches && e.touches[0].clientY);

        // Check if touch target is an actual sticker element inside a cubie
        var target = document.elementFromPoint(clientX, clientY) || e.target;
        var stickerEl = target.closest ? target.closest(".sticker") : null;
        var cubieEl = stickerEl ? stickerEl.closest(".cubie") : null;

        if (cubieEl && cubieEl.__data) {
            var face = "front";
            if (stickerEl) {
                for (var i = 0; i < STICKERS.length; i++) {
                    if (stickerEl.classList.contains(STICKERS[i])) { face = STICKERS[i]; break; }
                }
            }
            startTwist(cubieEl.__data, face, { clientX: clientX, clientY: clientY });
        } else {
            viewDrag = { x: clientX, y: clientY };
        }
    }

    function handleMove(e) {
        var clientX = e.clientX || (e.touches && e.touches[0].clientX);
        var clientY = e.clientY || (e.touches && e.touches[0].clientY);

        if (!clientX || !clientY) return;

        if (twist) {
            moveTwist({ clientX: clientX, clientY: clientY });
            if (e.cancelable) e.preventDefault();
        } else if (viewDrag) {
            var boost = touchBoost();
            viewRy += (clientX - viewDrag.x) * 0.8 * boost;
            viewRx -= (clientY - viewDrag.y) * 0.8 * boost;
            viewDrag.x = clientX;
            viewDrag.y = clientY;
            applyView();
            if (e.cancelable) e.preventDefault();
        }
    }

    function handleEnd() {
        if (twist) endTwist();
        if (viewDrag) viewDrag = null;
    }

    function setupPointer() {
        applyView();

        // Listeners attached directly to document & scene for unified touch registration
        document.addEventListener("pointerdown", handleStart, { passive: false });
        window.addEventListener("pointermove", handleMove, { passive: false });
        window.addEventListener("pointerup", handleEnd);

        document.addEventListener("touchstart", handleStart, { passive: false });
        window.addEventListener("touchmove", handleMove, { passive: false });
        window.addEventListener("touchend", handleEnd);
    }

    function setupButtons() {
        document.getElementById("solveBtn").addEventListener("click", solve);
        var resetBtn = document.getElementById("resetBtn");
        if (resetBtn) resetBtn.addEventListener("click", resetCube);
        var scrambleBtn = document.getElementById("scrambleBtn");
        if (scrambleBtn) scrambleBtn.addEventListener("click", scramble);
    }

    // Keep the background video always visible; only pause it when the tab
    // is hidden to save GPU/CPU.
    function setupVideo() {
        var video = document.getElementById("bgVideo");
        if (!video) return;
        document.addEventListener("visibilitychange", function () {
            if (document.hidden) {
                if (!video.paused) video.pause();
            } else {
                var p = video.play();
                if (p && p.catch) p.catch(function () {});
            }
        });
    }

    buildCubies();
    setupButtons();
    setupPointer();
    setupVideo();
    render();
    scramble();
})();
