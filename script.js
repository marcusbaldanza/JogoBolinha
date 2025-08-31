document.addEventListener('DOMContentLoaded', () => {
    // --- Referências Globais ---
    const modalBackdrop = document.getElementById('modal-backdrop');
    const startScreen = document.getElementById('start-screen');
    const resultsScreen = document.getElementById('results-screen');
    const rankingScreen = document.getElementById('ranking-screen');
    const startGameButton = document.getElementById('start-game-button');
    const playerNameInput = document.getElementById('player-name-input');
    const gameWrapper = document.getElementById('game-wrapper');
    const gameContainer = document.getElementById('game-container');
    const physicsCanvasContainer = document.getElementById('physics-canvas-container');
    const visualEffectsLayer = document.getElementById('visual-effects-layer');
    const uiPlayerName = document.getElementById('ui-player-name');
    const dropZone = document.getElementById('continuous-drop-zone');
    const multipliersContainer = document.getElementById('bucket-multipliers-container');
    const shopToolbar = document.getElementById('shop-toolbar');
    const resetButton = document.getElementById('reset-button');
    const finishUpgradeButton = document.getElementById('finish-upgrade-button');
    
    // --- Configurações do Jogo ---
    const boardWidth = 600, boardHeight = 600;
    const pegSize = 5, ballSize = 10;
    const rows = 12, cols = 15, numBuckets = 8, maxLevel = 7;
    const pegUpgradeCost = 25, bucketUpgradeCost = 100;
    const pegColors = { 1: '#e0e0e0', 2: '#28a745', 3: '#007bff', 4: '#fd7e14', 5: '#6f42c1', 6: '#dc3545', 7: '#000000' };

    // --- Variáveis de Estado do Jogo ---
    let totalScore = 0, currentRoundScore = 0, dropsLeft = 3, accumulatedTotalScore = 0, accumulatedUpgradesSpent = 0;
    let ballInPlay = false, isUpgradePhase = false;
    let bucketMultipliers = [], pegs = [];
    let currentLevel = 1, scoreGoal = 100, upgradePoints = 0;
    let playerName = '';
    
    const { Engine, Render, Runner, World, Bodies, Body, Events, Composite } = Matter;
    const engine = Engine.create();
	engine.positionIterations = 10; // Aumenta a precisão do cálculo de posição
	engine.velocityIterations = 8;  // Aumenta a precisão do cálculo de velocidade
    engine.world.gravity.y = 0.5;

    const render = Render.create({ element: physicsCanvasContainer, engine, options: { width: boardWidth, height: boardHeight, wireframes: true, background: 'transparent' } });
    const runner = Runner.create();

    function init() {
        showStartScreen();
        Render.run(render);
        Runner.run(runner, engine);
    }

    function showStartScreen() {
        modalBackdrop.classList.remove('hidden');
        startScreen.classList.remove('hidden');
        resultsScreen.classList.add('hidden');
        rankingScreen.classList.add('hidden');
        gameWrapper.classList.add('hidden');
    }

    function startGame() {
        playerName = playerNameInput.value.trim() || 'Jogador';
        
        modalBackdrop.classList.add('hidden');
        gameWrapper.classList.remove('hidden');
        
        World.clear(engine.world, false);
        pegs = [], bucketMultipliers = [], visualEffectsLayer.innerHTML = '';
        currentLevel = 1, scoreGoal = 100, accumulatedTotalScore = 0, accumulatedUpgradesSpent = 0;
        
        createBoard();
        startNextRound();
    }

    function startNextRound() {
        Composite.allBodies(engine.world).forEach(body => { if (body.label === 'ball') World.remove(engine.world, body); });
        totalScore = upgradePoints, upgradePoints = 0, dropsLeft = 3, ballInPlay = false, isUpgradePhase = false;
        
        shopToolbar.classList.add('hidden');
        gameContainer.classList.remove('hidden'); 
        
        dropZone.classList.remove('disabled');
        visualEffectsLayer.classList.remove('upgrade-mode');
        multipliersContainer.childNodes.forEach(c => c.classList.remove('upgrade-mode'));

        setupBucketMultipliers();
        displayBucketMultipliers();
        updateUI();
    }
    
    function createBoard() {
        const wallOptions = { isStatic: true, friction: 0, render: { visible: false } };
        const floorOptions = { isStatic: true, label: 'floor', render: { visible: false } };
        const wallMargin = 15;
        World.add(engine.world, [
            Bodies.rectangle(boardWidth/2, boardHeight-5, boardWidth, 10, floorOptions),
            Bodies.rectangle(wallMargin/2, boardHeight/2, wallMargin, boardHeight, wallOptions),
            Bodies.rectangle(boardWidth-wallMargin/2, boardHeight/2, wallMargin, boardHeight, wallOptions),
        ]);
        const pegSpacingX = boardWidth/cols, pegSpacingY = (boardHeight - 80)/rows;
        
        for (let r=0; r < rows - 2; r++) {
            for (let c=0; c<cols+1; c++) {
                let x=c*pegSpacingX; if(r%2===0)x+=pegSpacingX/2;
                if(x>wallMargin*2 && x<boardWidth-wallMargin*2){
                    const pegBody = Bodies.circle(x, pegSpacingY*(r+1.5), pegSize, {isStatic:true,label:'peg',restitution:0.6,friction:0.1,level:1});
                    pegs.push(pegBody); createPegVisual(pegBody);
                }
            }
        }
        World.add(engine.world, pegs);
        const bucketWidth = boardWidth / numBuckets;
        for (let i = 0; i <= numBuckets; i++) {
            const x = i * bucketWidth;
            World.add(engine.world, Bodies.rectangle(x, boardHeight - 40, 10, 80, { isStatic: true, 
        label: 'divider', 
        render: { visible: false },
        chamfer: { radius: 4 } }));
            if (i > 0 && i < numBuckets) {
                const dividerEl = document.createElement('div');
                dividerEl.className = 'bucket-divider-visual';
                dividerEl.style.left = `${x - 2}px`;
                visualEffectsLayer.appendChild(dividerEl);
            }
        }
    }

    function createPegVisual(pegBody) {
        const pegEl = document.createElement('div');
        pegEl.className = 'peg-visual';
        pegEl.style.width = pegEl.style.height = `${pegSize * 2}px`;
        pegEl.style.left = `${pegBody.position.x - pegSize}px`;
        pegEl.style.top = `${pegBody.position.y - pegSize}px`;
        if (pegBody.level === 7) pegEl.style.border = '1px solid white';
        pegEl.style.backgroundColor = pegColors[pegBody.level];
        pegEl.dataset.pegId = pegBody.id;
        visualEffectsLayer.appendChild(pegEl);
    }

    function setupBucketMultipliers() {
        if (bucketMultipliers.length === 0) bucketMultipliers = [2, 2, 2, 2, 3, 3, 4, 5];
        for (let i=bucketMultipliers.length-1; i>0; i--) { const j = Math.floor(Math.random()*(i+1)); [bucketMultipliers[i],bucketMultipliers[j]]=[bucketMultipliers[j],bucketMultipliers[i]]; }
        displayBucketMultipliers();
    }

    function displayBucketMultipliers() {
        if (multipliersContainer.children.length === 0) {
            bucketMultipliers.forEach((m, i) => { const el = document.createElement('div'); el.className='bucket-multiplier'; el.textContent=`${m}x`; el.dataset.index=i; multipliersContainer.appendChild(el); });
        } else { Array.from(multipliersContainer.children).forEach((el, i) => { el.textContent = `${bucketMultipliers[i]}x`; }); }
    }

    function dropBall(x) {
        if(dropsLeft>0 && !ballInPlay){
            ballInPlay=true, dropsLeft--, currentRoundScore=0;
            updateUI();
            const margin=ballSize*2; let dX=x; if(dX<margin)dX=margin; if(dX>boardWidth-margin)dX=boardWidth-margin;
            const ball = Bodies.circle(dX, 20, ballSize, {label:'ball',restitution:0.8,friction:0.05,isScored:false});
            World.add(engine.world, ball); Body.setVelocity(ball, {x:(Math.random()-0.5)*0.5, y:0});
        }
    }
    
    function updateUI() {
        const levelEl = document.getElementById('level');
        const scoreGoalEl = document.getElementById('score-goal');
        const totalScoreEl = document.getElementById('total-score');
        const dropsLeftEl = document.getElementById('drops-left');
        const currentRoundScoreEl = document.getElementById('current-round-score');
        const shopUpgradePointsEl = document.getElementById('shop-upgrade-points');
        const uiPlayerName = document.getElementById('ui-player-name');

        if (uiPlayerName) uiPlayerName.textContent = playerName;
        if (levelEl) levelEl.textContent = currentLevel;
        if (scoreGoalEl) scoreGoalEl.textContent = scoreGoal;
        if (totalScoreEl) totalScoreEl.textContent = totalScore;
        if (dropsLeftEl) dropsLeftEl.textContent = dropsLeft;
        if (currentRoundScoreEl) currentRoundScoreEl.textContent = currentRoundScore;
        if (shopUpgradePointsEl) shopUpgradePointsEl.textContent = upgradePoints;
    }


    Events.on(engine, 'collisionStart', (event) => {
        if(isUpgradePhase) return;
        event.pairs.forEach((pair) => {
            let ball, other;
            if(pair.bodyA.label==='ball'){ball=pair.bodyA;other=pair.bodyB;}else if(pair.bodyB.label==='ball'){ball=pair.bodyB;other=pair.bodyA;}else return;
            if(other.label==='peg'&&!ball.isScored){
                currentRoundScore+=other.level, updateUI();
                const ring=document.createElement('div');ring.className='light-ring-effect';ring.style.left=`${other.position.x-10}px`;ring.style.top=`${other.position.y-10}px`;ring.style.width=ring.style.height='20px';visualEffectsLayer.appendChild(ring);
                setTimeout(()=>ring.remove(),300);
            }
            if(other.label==='floor'&&!ball.isScored){
                ball.isScored=true, ballInPlay=false;
                const bIndex=Math.min(numBuckets-1,Math.floor(ball.position.x/(boardWidth/numBuckets)));
                const roundPoints = currentRoundScore * (bucketMultipliers[bIndex] || 1);
                totalScore += roundPoints;
                accumulatedTotalScore += roundPoints;
                updateUI();
                
                // CORREÇÃO: Lógica para "colar" a bola no fundo.
                setTimeout(() => {
                    Body.setStatic(ball, true); // Congela a bola
                    ball.isSensor = true;      // A torna um "fantasma" para outras bolas
                }, 100);

                setTimeout(setupBucketMultipliers, 200);
                if(dropsLeft===0)endOfRound();
            }
        });
    });
    // VERSÃO CORRIGIDA
	function endOfRound() {
    dropZone.classList.add('disabled');
    setTimeout(() => {
        if (totalScore < scoreGoal) { // Derrota
            saveScore(false); // Passa 'false' para indicar que não foi uma vitória final
            showResults(false);
        } else { // Vitória de fase
            if (currentLevel >= maxLevel) { // Vitória final
                saveScore(true); // Passa 'true' para indicar uma vitória completa
                showResults(true);
            } else { // Próxima fase
                // Não salva o placar, apenas vai para a loja
                upgradePoints = totalScore;
                startUpgradePhase();
            }
        }
    }, 500);
	}
    
    // CORREÇÃO CRÍTICA: Lógica de startUpgradePhase corrigida para não esconder o container principal
    function startUpgradePhase() {
        isUpgradePhase = true;
        
        // Apenas mostra a toolbar e ativa o modo de upgrade, não esconde o jogo
        shopToolbar.classList.remove('hidden');
        gameContainer.classList.remove('hidden'); // Garante que o jogo esteja visível

        visualEffectsLayer.classList.add('upgrade-mode');
        document.querySelectorAll('.peg-visual').forEach(p=>p.classList.add('upgrade-mode'));
        multipliersContainer.childNodes.forEach(c=>c.classList.add('upgrade-mode'));
        updateUI();
    }
    
    function handleUpgradeClick(event) {
        if(!isUpgradePhase)return;const target=event.target;
        if(target.classList.contains('bucket-multiplier')){
            if(upgradePoints>=bucketUpgradeCost){
                upgradePoints-=bucketUpgradeCost;
                accumulatedUpgradesSpent += bucketUpgradeCost;
                const i=parseInt(target.dataset.index);
                bucketMultipliers[i]++;
                target.textContent=`${bucketMultipliers[i]}x`;
                updateUI();
            } else alert('Pontos insuficientes!');
        } else if(target.classList.contains('peg-visual')){
            const pegBody=pegs.find(p=>p.id==target.dataset.pegId);if(!pegBody)return;
            if(upgradePoints>=pegUpgradeCost){
                if(pegBody.level<maxLevel){
                    upgradePoints-=pegUpgradeCost;
                    accumulatedUpgradesSpent += pegUpgradeCost;
                    pegBody.level++;
                    target.style.backgroundColor=pegColors[pegBody.level];
                    if(pegBody.level===maxLevel)target.style.border='1px solid white';
                    updateUI();
                } else alert('Pino no nível máximo!');
            } else alert('Pontos insuficientes!');
        }
    }

    function finishUpgrade() {
        isUpgradePhase = false, currentLevel++, scoreGoal += 100;
        shopToolbar.classList.add('hidden');
        startNextRound();
    }

    function showResults(didWinGame) {
        gameWrapper.classList.add('hidden');
        shopToolbar.classList.add('hidden');
        modalBackdrop.classList.remove('hidden');
        resultsScreen.classList.remove('hidden');
        rankingScreen.classList.add('hidden');

        document.getElementById('results-title').textContent = didWinGame ? 'Vitória!' : 'Fim de Jogo!';
        document.getElementById('results-player-name').textContent = playerName;
        document.getElementById('results-level').textContent = currentLevel;
        document.getElementById('results-total-score').textContent = accumulatedTotalScore;
        document.getElementById('results-upgrades-spent').textContent = accumulatedUpgradesSpent;
        
        const pegSummary = {};
        pegs.forEach(p => { pegSummary[p.level] = (pegSummary[p.level] || 0) + 1; });
        const pegResultsEl = document.getElementById('results-pegs');
        pegResultsEl.innerHTML = '';
        Object.entries(pegSummary).sort((a, b) => a[0] - b[0]).forEach(([lvl, count]) => {
            const item=document.createElement('div');item.className='peg-summary-item';
            const visual=document.createElement('div');visual.className='peg-summary-visual';visual.style.backgroundColor=pegColors[lvl];
            if(lvl==maxLevel)visual.style.border='1px solid white';
            item.append(visual,`Nível ${lvl}: ${count}`);pegResultsEl.appendChild(item);
        });
        
        const bucketResultsEl = document.getElementById('results-buckets');
        bucketResultsEl.innerHTML = '';
        [...bucketMultipliers].sort((a,b) => a-b).forEach(m => {const item=document.createElement('div');item.className='bucket-summary-item';item.textContent=`${m}x`;bucketResultsEl.appendChild(item);});
        
        document.getElementById('victory-emblem').classList.toggle('hidden', !didWinGame);
		
    }

    function saveScore(didWinGame) { // Aceita o novo parâmetro
    const scores = JSON.parse(localStorage.getItem('plinkoScores')) || [];
    const pegSummary = {};
    pegs.forEach(p => { pegSummary[p.level] = (pegSummary[p.level] || 0) + 1; });
    const newScore = { 
        name: playerName, 
        level: currentLevel, 
        score: accumulatedTotalScore,
        upgradesSpent: accumulatedUpgradesSpent,
        pegs: pegSummary,
        buckets: [...bucketMultipliers].sort((a,b)=>a-b),
        didWinGame: didWinGame // Adiciona a nova propriedade
    };
    scores.push(newScore);
    scores.sort((a, b) => b.score - a.score);
    localStorage.setItem('plinkoScores', JSON.stringify(scores.slice(0, 100)));
	}

    function showRanking() {
        resultsScreen.classList.add('hidden');
        rankingScreen.classList.remove('hidden');
        const scores = JSON.parse(localStorage.getItem('plinkoScores')) || [];
        const listEl = document.getElementById('ranking-list');
        listEl.innerHTML = '';
        if (scores.length === 0) { listEl.innerHTML = '<p>Nenhuma pontuação registrada. Seja o primeiro!</p>'; return; }
        scores.forEach((s, i) => {
            const item = document.createElement('div');
            item.className = 'ranking-item';
            const trophyIcon = s.didWinGame ? ' 🏆' : '';

            let pegsHtml = Object.entries(s.pegs).map(([lvl, count]) => 
                `<div class="peg-summary-item"><div class="peg-summary-visual" style="background-color:${pegColors[lvl]}; ${lvl == maxLevel ? 'border: 1px solid white;' : ''}"></div> ${count}</div>`
            ).join('');
            
            let bucketsHtml = s.buckets.map(m => `<div class="bucket-summary-item">${m}x</div>`).join('');

            item.innerHTML = `
                <div class="ranking-header">
                    <span class="rank">${i+1}.</span>
                    <span class="name">${s.name} (Fase ${s.level})${trophyIcon}</span>
                    <span class="score">${s.score} pts</span>
                </div>
                <div class="ranking-details">
                    <div>Gastos: ${s.upgradesSpent} | Pinos: ${pegsHtml} | Baldes: ${bucketsHtml}</div>
                </div>
            `;
            listEl.appendChild(item);
        });
    }
    
    // --- Event Listeners ---
    startGameButton.addEventListener('click', startGame);
    document.getElementById('play-again-button').addEventListener('click', startGame);
    document.getElementById('change-name-button').addEventListener('click', showStartScreen);
    document.getElementById('show-ranking-button').addEventListener('click', showRanking);
    document.getElementById('back-to-results-button').addEventListener('click', () => showResults(currentLevel >= maxLevel && totalScore >= scoreGoal));
    dropZone.addEventListener('click', (event) => dropBall(event.offsetX));
    resetButton.addEventListener('click', () => showResults(false));
    finishUpgradeButton.addEventListener('click', finishUpgrade);
    visualEffectsLayer.addEventListener('click', handleUpgradeClick);
    multipliersContainer.addEventListener('click', handleUpgradeClick);
    
    // --- Início ---
    init();
});