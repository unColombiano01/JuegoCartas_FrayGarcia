const API = 'https://deckofcardsapi.com/api/deck';
const BACK = 'https://deckofcardsapi.com/static/img/back.png';

const SUITS = { SPADES: '♠', HEARTS: '♥', DIAMONDS: '♦', CLUBS: '♣' };
const VALUES = ['ACE','2','3','4','5','6','7','8','9','10','JACK','QUEEN','KING'];
const RED = new Set(['HEARTS','DIAMONDS']);

let deckId = null;
let stock = [];
let waste = [];
let foundations = [[], [], [], []]; 
let tableau = [[], [], [], [], [], [], []]; 
let selected = null;
let history = [];

const status = (msg) => document.getElementById('status').textContent = msg;

async function fetchJSON(url) {
  const res = await fetch(url);
  return res.json();
}

async function newGame() {
  document.getElementById('win-overlay').classList.remove('show');
  document.getElementById('btn-undo').disabled = true;
  status('Barajando...');
  selected = null;
  history = [];


  const data = await fetchJSON(`${API}/new/shuffle/?deck_count=1`);
  deckId = data.deck_id;


  const drawn = await fetchJSON(`${API}/${deckId}/draw/?count=52`);
  const cards = drawn.cards;


  tableau = [[], [], [], [], [], [], []];
  foundations = [[], [], [], []];
  waste = [];
  let idx = 0;
  for (let col = 0; col < 7; col++) {
    for (let row = 0; row <= col; row++) {
      tableau[col].push({ card: cards[idx++], faceUp: row === col });
    }
  }
  stock = cards.slice(idx).reverse(); // rest goes to stock

  render();
  status('¡Buena suerte!');
}

function render() {
  renderStock();
  renderWaste();
  renderFoundations();
  renderTableau();
  checkWin();
}

function renderStock() {
  const slot = document.getElementById('stock-slot');
  slot.innerHTML = stock.length > 0
    ? `<img src="${BACK}" style="width:100%;height:100%;border-radius:8px;cursor:pointer;">`
    : `<span class="suit-icon" style="cursor:pointer;opacity:0.5;">↺</span>`;
  slot.onclick = clickStock;
}

function renderWaste() {
  const slot = document.getElementById('waste-slot');
  slot.innerHTML = '';
  if (waste.length === 0) return;
  const c = waste[waste.length - 1];
  const div = makeCardEl(c, 'waste', 0, true);
  div.style.position = 'absolute';
  slot.appendChild(div);
}

function renderFoundations() {
  const suits = ['SPADES', 'HEARTS', 'DIAMONDS', 'CLUBS'];
  for (let i = 0; i < 4; i++) {
    const slot = document.getElementById(`f${i}`);
    const pile = foundations[i];
    if (pile.length === 0) {
      slot.innerHTML = `<span class="suit-icon">${SUITS[suits[i]]}</span>`;
      slot.onclick = () => moveToFoundation(i);
    } else {
      const c = pile[pile.length - 1];
      slot.innerHTML = '';
      const div = makeCardEl(c, 'foundation', i, true);
      div.style.position = 'absolute';
      slot.appendChild(div);
      slot.onclick = null;
    }
  }
}

function renderTableau() {
  const OFFSET_DOWN = 20;
  const OFFSET_FACE = 28;
  for (let col = 0; col < 7; col++) {
    const colEl = document.getElementById(`col${col}`);
    colEl.innerHTML = '';
    const pile = tableau[col];

    if (pile.length === 0) {
      colEl.style.minHeight = `112px`;
      const slot = document.createElement('div');
      slot.className = 'slot';
      slot.onclick = () => placeSelected('tableau', col, 0);
      colEl.appendChild(slot);
      continue;
    }

    let topY = 0;
    pile.forEach((item, idx) => {
      const div = makeCardEl(item.card, 'tableau', col, item.faceUp, idx);
      div.style.top = topY + 'px';
      colEl.appendChild(div);
      topY += item.faceUp ? OFFSET_FACE : OFFSET_DOWN;
    });

    colEl.style.minHeight = (topY - (pile[pile.length - 1].faceUp ? OFFSET_FACE : OFFSET_DOWN) + 112) + 'px';
  }
}

function makeCardEl(card, from, fromIdx, faceUp, stackIdx) {
  const div = document.createElement('div');
  div.className = 'card col-card' + (faceUp ? '' : ' face-down');

  if (faceUp) {
    div.innerHTML = `<img src="${card.images.png}" alt="${card.code}">`;
    div.onclick = (e) => { e.stopPropagation(); handleCardClick(card, from, fromIdx, stackIdx); };
  } else {
    div.innerHTML = `<img src="${BACK}" alt="back">`;
    div.onclick = (e) => { e.stopPropagation(); flipCard(from, fromIdx, stackIdx); };
  }


  if (selected && faceUp) {
    if (from === 'waste' && selected.from === 'waste') div.classList.add('selected');
    if (from === 'tableau' && selected.from === 'tableau' && selected.fromIdx === fromIdx && selected.stackIdx === stackIdx) div.classList.add('selected');
  }
  return div;
}

function clickStock() {
  saveHistory();
  if (stock.length === 0) {
    stock = [...waste].reverse();
    waste = [];
  } else {
    waste.push(stock.pop());
  }
  selected = null;
  render();
}

function handleCardClick(card, from, fromIdx, stackIdx) {
  if (!selected) {
    if (from === 'waste') {
      selected = { from: 'waste', card };
    } else if (from === 'tableau') {
      const cards = tableau[fromIdx].slice(stackIdx);
      if (cards[0].faceUp) selected = { from: 'tableau', fromIdx, stackIdx, cards };
    }
    render();
    return;
  }

  if (from === 'tableau') {
    placeSelected('tableau', fromIdx, stackIdx);
  } else if (from === 'foundation') {
    moveToFoundation(fromIdx);
  } else {
    selected = null;
    render();
  }
}

function placeSelected(to, toCol, toIdx) {
  if (!selected) return;

  const cards = selected.from === 'waste'
    ? [{ card: selected.card, faceUp: true }]
    : selected.cards;

  const topCard = cards[0].card;

  if (to === 'tableau') {
    const col = tableau[toCol];
    if (col.length === 0) {
      if (topCard.value !== 'KING') { selected = null; render(); return; }
    } else {
      const target = col[col.length - 1];
      if (!target.faceUp) { selected = null; render(); return; }
      const targetVal = VALUES.indexOf(target.card.value);
      const moveVal = VALUES.indexOf(topCard.value);
      const isRed = RED.has(topCard.suit);
      const targetRed = RED.has(target.card.suit);
      if (moveVal !== targetVal - 1 || isRed === targetRed) { selected = null; render(); return; }
    }

    saveHistory();
    if (selected.from === 'waste') {
      waste.pop();
    } else {
      tableau[selected.fromIdx].splice(selected.stackIdx);
      if (tableau[selected.fromIdx].length > 0) {
        tableau[selected.fromIdx][tableau[selected.fromIdx].length - 1].faceUp = true;
      }
    }
    tableau[toCol].push(...cards);
    selected = null;
    render();
  }
}

function moveToFoundation(foundIdx) {
  let card;
  if (selected && selected.from === 'waste') {
    card = selected.card;
  } else if (selected && selected.from === 'tableau' && selected.cards.length === 1) {
    card = selected.cards[0].card;
  } else if (!selected) return;
  else { selected = null; render(); return; }

  const pile = foundations[foundIdx];
  const suits = ['SPADES', 'HEARTS', 'DIAMONDS', 'CLUBS'];
  if (card.suit !== suits[foundIdx]) { selected = null; render(); return; }
  const expected = pile.length === 0 ? 'ACE' : VALUES[VALUES.indexOf(pile[pile.length - 1].value) + 1];
  if (card.value !== expected) { selected = null; render(); return; }

  saveHistory();
  if (selected.from === 'waste') {
    waste.pop();
  } else {
    const col = selected.fromIdx;
    tableau[col].splice(selected.stackIdx);
    if (tableau[col].length > 0) tableau[col][tableau[col].length - 1].faceUp = true;
  }
  pile.push(card);
  selected = null;
  render();
}

function flipCard(from, fromIdx, stackIdx) {
  if (from === 'tableau') {
    const col = tableau[fromIdx];
    if (stackIdx === col.length - 1 && !col[stackIdx].faceUp) {
      saveHistory();
      col[stackIdx].faceUp = true;
      render();
    }
  }
}

function saveHistory() {
  history.push({
    stock: JSON.parse(JSON.stringify(stock)),
    waste: JSON.parse(JSON.stringify(waste)),
    foundations: JSON.parse(JSON.stringify(foundations)),
    tableau: JSON.parse(JSON.stringify(tableau)),
  });
  document.getElementById('btn-undo').disabled = false;
}

function undo() {
  if (history.length === 0) return;
  const prev = history.pop();
  stock = prev.stock;
  waste = prev.waste;
  foundations = prev.foundations;
  tableau = prev.tableau;
  selected = null;
  document.getElementById('btn-undo').disabled = history.length === 0;
  render();
}

function checkWin() {
  const done = foundations.every(f => f.length === 13);
  if (done) {
    setTimeout(() => document.getElementById('win-overlay').classList.add('show'), 300);
  }
}


document.querySelectorAll('.foundation').forEach((el, i) => {
  el.addEventListener('click', () => {
    if (selected) moveToFoundation(i);
  });
});

document.getElementById('btn-new').onclick = newGame;
document.getElementById('btn-undo').onclick = undo;


newGame();
