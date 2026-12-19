const express = require('express');
const fs = require('fs');
const app = express();
app.use(express.json());
app.use(express.static('public'));

const DB_FILE = './database.json';

// Default starting data
let db = {
    users: [
        { name: 'Super Admin', phone: '0700000000', password: 'fahad999', balance: 50000, stars: 50, cardPlays: 0, isAdmin: true }
    ],
    withdrawals: [],
    deposits: [],
    gameSettings: { gameActive: true }
};

// Load saved data if database.json exists
if (fs.existsSync(DB_FILE)) {
    db = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
}

function saveDB() {
    fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2));
}

let users = db.users;
let withdrawals = db.withdrawals;
let deposits = db.deposits;
let gameSettings = db.gameSettings;

// 1. Register (Takes user directly to dashboard on frontend)
app.post('/api/register', (req, res) => {
    const { name, phone, password } = req.body;
    if (!name || !phone || !password) return res.status(400).json({ error: 'Name, phone number, and password are required' });
    if (users.find(u => u.phone === phone)) return res.status(400).json({ error: 'Phone already registered' });

    const newUser = { name, phone, password, balance: 0, stars: 0, cardPlays: 0, isAdmin: false };
    users.push(newUser);
    res.json({ success: true, user: newUser });
});


// 2. Login
app.post('/api/login', (req, res) => {
    const { phone, password } = req.body;
    const user = users.find(u => u.phone === phone && u.password === password);
    if (!user) return res.status(401).json({ error: 'Invalid phone number or password' });
    res.json({ success: true, user });
});

// Get latest user info
app.get('/api/user/:phone', (req, res) => {
    const user = users.find(u => u.phone === req.params.phone);
    if (!user) return res.status(404).json({ error: 'User not found' });
    res.json({ success: true, user });
});

// 3. Deposit (Minimum 10,000 UGX)
// 3. Deposit Request via Airtel Money (0740399509 - Fahad)
app.post('/api/deposit', (req, res) => {
    const { phone, amount, senderPhone, transactionId } = req.body;
    const numAmount = Number(amount);
    const user = users.find(u => u.phone === phone);

    if (!user) return res.status(404).json({ error: 'User not found' });
    if (numAmount < 10000) return res.status(400).json({ error: 'Minimum deposit is 10,000 UGX' });
    if (!senderPhone || !transactionId) return res.status(400).json({ error: 'Enter your Airtel number and Transaction ID' });

    deposits.push({
        id: Date.now(),
        name: user.name || 'Player',
        phone: user.phone,
        senderPhone,
        transactionId,
        amount: numAmount,
        status: 'Pending',
        time: new Date().toLocaleTimeString()
    });

    res.json({ success: true, message: 'Deposit submitted! Waiting for Admin confirmation.' });
});


// 4. Withdraw (Minimum 10,000 UGX)
app.post('/api/withdraw', (req, res) => {
    const { phone, amount } = req.body;
    const numAmount = Number(amount);
    const user = users.find(u => u.phone === phone);
    if (!user) return res.status(404).json({ error: 'User not found' });
if (numAmount < 5000) return res.status(400).json({ error: 'Minimum withdrawal is 5,000 UGX' });
    if (user.balance < numAmount) return res.status(400).json({ error: 'Insufficient balance' });

    user.balance -= numAmount;
    withdrawals.push({
        id: Date.now(),
        phone,
        amount: numAmount,
        status: 'Pending',
        time: new Date().toLocaleTimeString()
    });
    res.json({ success: true, user });
});

// 5. GAME 1: 1-10 Cards (Lose 2 times, Win on the 3rd time)
app.post('/api/game/cards', (req, res) => {
    const { phone, chosenNumber, stake } = req.body;
    const bet = Number(stake);
    const picked = Number(chosenNumber);
    const user = users.find(u => u.phone === phone);

    if (!gameSettings.gameActive) return res.status(403).json({ error: 'Games paused by Admin' });
    if (!user) return res.status(404).json({ error: 'User not found' });
    if (bet < 1000 || user.balance < bet) return res.status(400).json({ error: 'Insufficient balance (Min bet 1,000 UGX)' });

    user.balance -= bet;
    user.cardPlays = (user.cardPlays || 0) + 1;

    // Lose on 1st and 2nd play, Win on 3rd play (every multiple of 3)
    const isWin = (user.cardPlays % 3 === 0);
    let winningCard = picked;
    let payout = 0;

    if (isWin) {
        payout = bet * 2;
        user.balance += payout;
    } else {
        // Pick a different card number so user loses
        const others = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].filter(n => n !== picked);
        winningCard = others[Math.floor(Math.random() * others.length)];
    }

    res.json({ success: true, isWin, winningCard, payout, user });
});

// 6. GAME 2: Traffic Lights (2k, 4k, 6k, 10k stakes)
app.post('/api/game/traffic', (req, res) => {
    const { phone, color, stake } = req.body;
    const bet = Number(stake);
    const allowedStakes =[2000, 4000, 6000, 10000]
;

    const user = users.find(u => u.phone === phone);

    if (!gameSettings.gameActive) return res.status(403).json({ error: 'Games paused by Admin' });
    if (!user) return res.status(404).json({ error: 'User not found' });
    if (!allowedStakes.includes(bet)) return res.status(400).json({ error: 'Invalid stake amount' });
    if (user.balance < bet) return res.status(400).json({ error: 'Insufficient balance' });

    user.balance -= bet;
    const colors = ['RED', 'YELLOW', 'GREEN'];
    const resultColor = colors[Math.floor(Math.random() * colors.length)];
    const isWin = (color === resultColor);
    let payout = 0;

    if (isWin) {
        payout = bet * 2;
        user.balance += payout;
    }

    res.json({ success: true, isWin, resultColor, payout, user });
});

// 7. GAME 3: Auction Bid Placement
app.post('/api/game/auction-bid', (req, res) => {
    const { phone, itemName, bidAmount } = req.body;
    const bet = Number(bidAmount);
    const user = users.find(u => u.phone === phone);

    if (!gameSettings.gameActive) return res.status(403).json({ error: 'Games paused by Admin' });
    if (!user) return res.status(404).json({ error: 'User not found' });
    if (bet < 1000 || user.balance < bet) return res.status(400).json({ error: 'Insufficient balance' });

    user.balance -= bet;
    res.json({ success: true, user });
});
// Private Admin Security Check
const ADMIN_SECRET = 'FAHAD_PRIVATE_2026';

app.use('/api/admin', (req, res, next) => {
    if (req.headers['x-admin-secret'] !== ADMIN_SECRET) {
        return res.status(403).json({ error: 'Access Denied: Private Admin Only' });
    }
    next();
});

app.get('/api/admin/data', (req, res) => {
    res.json({ users, withdrawals, deposits, gameSettings });
});

// Admin: Approve or Reject Airtel Money Deposit
app.post('/api/admin/deposit-action', (req, res) => {
    const { id, action } = req.body;
    const dep = deposits.find(item => item.id === id);
    if (dep && dep.status === 'Pending') {
        dep.status = action; // 'Approved' or 'Rejected'
        if (action === 'Approved') {
            const user = users.find(u => u.phone === dep.phone);
            if (user) user.balance += dep.amount;
        }
    }
    res.json({ success: true });
});


app.post('/api/admin/update-user', (req, res) => {
    const { phone, balance, stars } = req.body;
    const user = users.find(u => u.phone === phone);
    if (user) {
        user.balance = Number(balance);
        user.stars = Number(stars);
    }
    res.json({ success: true });
});
// Admin: Add Funds (Top-Up) to a Player's Account
app.post('/api/admin/add-funds', (req, res) => {
    const { phone, amount } = req.body;
    const addAmount = Number(amount);
    const user = users.find(u => u.phone === phone);

    if (!user) return res.status(404).json({ error: 'Player phone number not found' });
    if (!addAmount || addAmount <= 0) return res.status(400).json({ error: 'Enter a valid amount greater than 0' });

    user.balance += addAmount;
    res.json({ success: true, user });
});

// Admin: Add a New User Manually
app.post('/api/admin/add-user', (req, res) => {
    const { name, phone, password, balance } = req.body;
    if (!phone || !password) return res.status(400).json({ error: 'Phone and password required' });
    if (users.find(u => u.phone === phone)) return res.status(400).json({ error: 'Phone already exists' });

    users.push({
        name: name || 'Player',
        phone,
        password,
        balance: Number(balance) || 0,
        stars: 0,
        cardPlays: 0,
        isAdmin: false
    });
    res.json({ success: true });
});

// Admin: Delete User
app.post('/api/admin/delete-user', (req, res) => {
    const { phone } = req.body;
    users = users.filter(u => u.phone !== phone || u.isAdmin);
    res.json({ success: true });
});

// Admin: Approve or Reject Withdrawal
app.post('/api/admin/withdrawal-action', (req, res) => {
    const { id, action } = req.body;
    const w = withdrawals.find(item => item.id === id);
    if (w && w.status === 'Pending') {
        w.status = action;
        if (action === 'Rejected') {
            const user = users.find(u => u.phone === w.phone);
            if (user) user.balance += w.amount;
        }
    }
    res.json({ success: true });
});

app.post('/api/admin/toggle-game', (req, res) => {
    gameSettings.gameActive = !gameSettings.gameActive;
    res.json({ success: true, gameSettings });
    });

    // GAME 4: Matatu
app.post('/api/game/matatu-start', (req, res) => {
    const { phone } = req.body;
    const user = users.find(u => u.phone === phone);
    if (!gameSettings.gameActive) return res.status(403).json({ error: 'Games paused by Admin' });
    if (!user || user.balance < 1000) return res.status(400).json({ error: 'Need at least 1,000 UGX to play Matatu!' });

    user.balance -= 1000;
    if (typeof saveDB === 'function') saveDB();
    res.json({ success: true, user });
});

app.post('/api/game/matatu-win', (req, res) => {
    const { phone } = req.body;
    const user = users.find(u => u.phone === phone);
    if (user) {
        user.balance += 2000;
        if (typeof saveDB === 'function') saveDB();
    }
    res.json({ success: true, user });
});

// GAME 5: Spin & Win Wheel
app.post('/api/game/spin-wheel', (req, res) => {
    const { phone, stake, winAmount } = req.body;
    const user = users.find(u => u.phone === phone);
    if (!gameSettings.gameActive) return res.status(403).json({ error: 'Games paused by Admin' });
    if (!user || user.balance < Number(stake)) return res.status(400).json({ error: 'Insufficient balance (Need 2,000 UGX)' });

    user.balance -= Number(stake);
    const safeWin = Math.min(2000, Number(winAmount) || 0);
    user.balance += safeWin;
    res.json({ success: true, user });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
