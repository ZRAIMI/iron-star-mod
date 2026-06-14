// ===== IRON STAR RPG - MAIN.JS =====
const ICON_STAR = "[#FFD700]★[]";
const ICON_FIRE = "[#FF5500]火[]";
const ICON_COIN = "[#FFAA00]●[]";
const ICON_BP = "[#FF00FF]◆[]";

// ===== БАЗА =====
let users = {};
let auction = [];
let trades = {};
let friends = {};
let friendRequests = {};
let clans = {};
let battlePassLevels = 20;
let battlePassPrice = 720;
let battlePassMoneyPrice = 299;
let admins = [];

let bpFreeRewards = {2:50,4:50,6:50,8:50,10:100,12:50,14:50,16:50,18:50};
let bpPremiumFire = {3:100,5:100,7:100,9:100,11:100,13:100,15:100,17:100,19:200};
let bpPremiumSkin = {20:"default"};
let claimedFree = {};
let claimedPremium = {};

// ===== СКИНЫ =====
let shipSprites = {
    "default": "ship-default",
    "fire": "ship-fire",
    "ice": "ship-ice",
    "gold": "ship-gold",
    "shadow": "ship-shadow",
    "dragon": "ship-dragon"
};

function applySkin(player, skinName) {
    try {
        var spriteName = shipSprites[skinName];
        if (!spriteName) return;
        var atlas = Core.atlas.find(spriteName);
        if (atlas == null) return;
        if (player.unit() == null) return;
        player.unit().type.sprite = atlas;
        player.unit().type.fullIcon = atlas;
    } catch(err) {}
}

// ===== СЕЗОН =====
let topRewardsGiven = null;
let seasonEnd = null;

function setSeasonEnd() {
    let now = new Date();
    seasonEnd = new Date(now.getFullYear(), now.getMonth() + 1, 1);
}
setSeasonEnd();

function giveTopRewards() {
    let now = new Date();
    if (now < seasonEnd) return;
    let sorted = Object.entries(users).filter(function(e){ return e[1].password; }).sort(function(a, b){ return b[1].kills - a[1].kills; });
    let rewards = {0:100, 1:50, 2:25};
    let month = now.getMonth() + "-" + now.getFullYear();
    if (topRewardsGiven === month) return;
    topRewardsGiven = month;
    let medals = ["🥇","🥈","🥉"];
    for (let i=0; i<3 && i<sorted.length; i++) {
        let uid = sorted[i][0];
        users[uid].fire += rewards[i];
        let tp = Vars.playerGroup.find(function(pl){ return pl.uuid() === uid; });
        if(tp) tp.sendMessage("[gold]" + medals[i] + " Ты занял " + (i+1) + " место! +" + rewards[i] + " 🔥");
    }
    for (let id in users) { let u = users[id]; if(u.password) { u.kills = 0; u.wins = 0; u.battlePassLevel = 0; } }
    auction = []; trades = {};
    setSeasonEnd();
    Call.sendMessage("[gold]🏆 Новый сезон! Топ-3 получили награды!");
}

// ===== СОХРАНЕНИЕ ДРУЗЕЙ =====
function saveFriends() {
    try {
        var file = new java.io.File(Vars.dataDirectory, "ironstar_friends.json");
        var writer = new java.io.FileWriter(file);
        writer.write(JSON.stringify({ friends: friends, requests: friendRequests }));
        writer.close();
    } catch(e){}
}

function loadFriends() {
    try {
        var file = new java.io.File(Vars.dataDirectory, "ironstar_friends.json");
        if(!file.exists()) return;
        var reader = new java.io.BufferedReader(new java.io.FileReader(file));
        var json = "", line;
        while((line = reader.readLine()) != null) json += line;
        reader.close();
        var data = JSON.parse(json);
        friends = data.friends || {};
        friendRequests = data.requests || {};
    } catch(e){}
}

Events.on(EventType.ClientLoadEvent, function(e){ loadFriends(); });

// ===== ЗАХОД =====
Events.on(EventType.PlayerJoin, function(e){
    const p = e.player;
    const uuid = p.uuid();
    if (!users[uuid]) {
        users[uuid] = {
            password: null, balance: 100, fire: 0, kills: 0, deaths: 0,
            wins: 0, playtime: 0, rank: "Игрок", skins: ["default"],
            equippedSkin: "default", battlePass: false, battlePassLevel: 0
        };
        claimedFree[uuid] = [];
        claimedPremium[uuid] = [];
    }
    const u = users[uuid];
    p.sendMessage(ICON_STAR + " Добро пожаловать на Iron Star!");
    if (!u.password) {
        p.sendMessage("[red]Введи /reg пароль пароль");
        Time.runTask(600, function(){ if (!u.password) p.con.kick("Не зарегистрировался"); });
    } else {
        p.sendMessage("[green]Введи /login пароль");
        Time.runTask(600, function(){ p.con.kick("Не вошёл за 60 сек"); });
    }
    Time.runTask(30, function(){
        if(u.equippedSkin && u.equippedSkin !== "default") applySkin(p, u.equippedSkin);
    });
});

// ===== КОМАНДЫ =====
Events.on(EventType.PlayerChatEvent, function(e){
    const msg = e.message.trim().split(" ");
    const p = e.player;
    const uuid = p.uuid();
    const cmd = msg[0].toLowerCase();
    const u = users[uuid];

    if (cmd === "/reg" && msg.length === 3 && msg[1] === msg[2]) {
        if (u.password) { p.sendMessage("[red]Уже зарегистрирован!"); return; }
        u.password = msg[1]; p.sendMessage("[green]✅ /login " + msg[1]);
    }
    if (cmd === "/login" && msg.length === 2) {
        if (u.password === msg[1]) { p.sendMessage("[green]✅ " + p.name()); showProfile(p); }
        else p.sendMessage("[red]Неверный пароль!");
    }
    if (cmd === "/menu") { if (!u.password) return; showMainMenu(p); }
    if (cmd === "/profile") { if (!u.password) return; showProfile(p); }
    if (cmd === "/topkills") showTop(p, "kills", "🗡️ ТОП УБИЙЦ");
    if (cmd === "/topmoney") showTop(p, "balance", ICON_COIN + " ТОП БОГАЧЕЙ");

    if (cmd === "/skins") {
        if (!u.password) return;
        p.sendMessage(ICON_STAR + " ТВОИ СКИНЫ:");
        u.skins.forEach(function(s, i){ p.sendMessage((i+1) + ". " + s + (s === u.equippedSkin ? " [ЭКИП]" : "")); });
        p.sendMessage("[yellow]/equip номер — надеть");
    }
    if (cmd === "/equip" && msg.length === 2) {
        const idx = parseInt(msg[1]) - 1;
        if (u.skins[idx]) {
            u.equippedSkin = u.skins[idx];
            applySkin(p, u.equippedSkin);
            p.sendMessage("[green]✅ Скин " + u.equippedSkin + " надет!");
        }
    }

    if (cmd === "/bp") {
        p.sendMessage(ICON_BP + " BP " + u.battlePassLevel + "/" + battlePassLevels);
        p.sendMessage(ICON_FIRE + " Огоньков: " + u.fire);
        if (!u.battlePass) {
            p.sendMessage("[yellow]/buybp — " + battlePassPrice + " 🔥 | /donate — " + battlePassMoneyPrice + "₽");
        }
        p.sendMessage("[yellow]/bpfree — бесплатно");
        if (u.battlePass) p.sendMessage("[yellow]/bppremium — премиум");
    }
    if (cmd === "/bpfree") {
        if (!u.password) return;
        let total = 0;
        for (let lvl = 1; lvl <= u.battlePassLevel; lvl++) {
            if (bpFreeRewards[lvl] && !claimedFree[uuid].includes(lvl)) { total += bpFreeRewards[lvl]; claimedFree[uuid].push(lvl); }
        }
        if (total > 0) { u.fire += total; p.sendMessage("[green]✅ +" + total + " 🔥"); }
        else p.sendMessage("[yellow]Нет наград.");
    }
    if (cmd === "/bppremium") {
        if (!u.password) return;
        if (!u.battlePass) { p.sendMessage("[red]Купи BP!"); return; }
        let totalFire = 0, skinsGot = [];
        for (let lvl = 1; lvl <= u.battlePassLevel; lvl++) {
            if (bpPremiumFire[lvl] && !claimedPremium[uuid].includes(lvl)) { totalFire += bpPremiumFire[lvl]; claimedPremium[uuid].push(lvl); }
            if (bpPremiumSkin[lvl] && !claimedPremium[uuid].includes(lvl)) {
                let skin = bpPremiumSkin[lvl];
                if (!u.skins.includes(skin)) { u.skins.push(skin); skinsGot.push(skin); }
                claimedPremium[uuid].push(lvl);
            }
        }
        if (totalFire > 0) u.fire += totalFire;
        p.sendMessage("[green]✅ +" + totalFire + " 🔥" + (skinsGot.length > 0 ? " + скин: " + skinsGot.join(", ") : ""));
    }
    if (cmd === "/buybp") {
        if (u.battlePass) { p.sendMessage("[red]Уже куплен!"); return; }
        if (u.fire >= battlePassPrice) { u.fire -= battlePassPrice; u.battlePass = true; p.sendMessage("[green]✅ BP!"); }
        else p.sendMessage("[red]Мало огоньков!");
    }
    if (cmd === "/donate") { p.sendMessage(ICON_STAR + " ДОНАТ: https://donate.example.com"); }

    if (cmd === "/auc") { if (!u.password) return; showAuction(p); }
    if (cmd === "/aucsell" && msg.length >= 3) {
        const skin = msg[1], price = parseInt(msg[2]);
        if (!u.skins.includes(skin) || skin === "default") return;
        u.skins = u.skins.filter(function(s){ return s !== skin; });
        auction.push({ seller: p.name(), skin: skin, price: price });
        p.sendMessage("[green]✅ " + skin + " за " + price + " 🔥");
    }
    if (cmd === "/aucbuy" && msg.length === 2) {
        const id = parseInt(msg[1]) - 1;
        if (!auction[id] || auction[id].seller === p.name() || u.fire < auction[id].price) return;
        u.fire -= auction[id].price; u.skins.push(auction[id].skin);
        let bought = auction[id].skin; auction.splice(id, 1);
        p.sendMessage("[green]✅ " + bought + " куплен!");
    }
    if (cmd === "/aucmy") {
        let mine = auction.filter(function(l){ return l.seller === p.name(); });
        if (mine.length === 0) p.sendMessage("[yellow]Нет лотов");
        else mine.forEach(function(l, i){ p.sendMessage((i+1) + ". " + l.skin + " — " + l.price + " 🔥"); });
    }
    if (cmd === "/auccancel" && msg.length === 2) {
        let mine = auction.filter(function(l){ return l.seller === p.name(); });
        const idx = parseInt(msg[1]) - 1;
        if (!mine[idx]) return;
        u.skins.push(mine[idx].skin);
        auction = auction.filter(function(l){ return !(l.seller === p.name() && l.skin === mine[idx].skin); });
        p.sendMessage("[green]✅ Скин возвращён!");
    }

    if (cmd === "/trade" && msg.length === 3) {
        const target = msg[1], mySkin = msg[2];
        if (!u.skins.includes(mySkin) || mySkin === "default") return;
        let found = false;
        for (let tid in users) {
            if (users[tid].name === target && users[tid].password) {
                trades[uuid] = { target: tid, mySkin: mySkin };
                p.sendMessage("[yellow]Обмен: " + mySkin + " → " + target);
                let tp = Vars.playerGroup.find(function(pl){ return pl.uuid() === tid; });
                if(tp) tp.sendMessage("[yellow]" + p.name() + " предлагает " + mySkin + ". /tradereply твойСкин");
                found = true;
            }
        }
        if(!found) p.sendMessage("[red]Игрок не найден!");
    }
    if (cmd === "/tradereply" && msg.length === 2) {
        const theirSkin = msg[1];
        if (!u.skins.includes(theirSkin) || theirSkin === "default") return;
        let trade = null, traderId = null;
        for (let tid in trades) { if (trades[tid].target === uuid) { trade = trades[tid]; traderId = tid; break; } }
        if (!trade) { p.sendMessage("[red]Нет предложений!"); return; }
        let trader = users[traderId];
        trader.skins = trader.skins.filter(function(s){ return s !== trade.mySkin; });
        u.skins = u.skins.filter(function(s){ return s !== theirSkin; });
        trader.skins.push(theirSkin); u.skins.push(trade.mySkin);
        p.sendMessage("[green]✅ Обмен: -" + theirSkin + " +" + trade.mySkin);
        let tp = Vars.playerGroup.find(function(pl){ return pl.uuid() === traderId; });
        if(tp) tp.sendMessage("[green]✅ Обмен: -" + trade.mySkin + " +" + theirSkin);
        delete trades[traderId];
    }
    if (cmd === "/tradedecline") {
        for (let tid in trades) { if (trades[tid].target === uuid) { delete trades[tid]; p.sendMessage("[red]Отклонён"); return; } }
        p.sendMessage("[red]Нет предложений!");
    }

    if (cmd === "/friend" && msg.length === 2) {
        if (!u.password) return;
        let target = msg[1], targetId = null;
        for (let tid in users) { if (users[tid].name === target && users[tid].password) { targetId = tid; break; } }
        if (!targetId) { p.sendMessage("[red]Игрок не найден!"); return; }
        if (targetId === uuid) { p.sendMessage("[red]Нельзя!"); return; }
        if (!friends[uuid]) friends[uuid] = [];
        if (friends[uuid].includes(targetId)) { p.sendMessage("[red]Уже в друзьях!"); return; }
        if (!friendRequests[targetId]) friendRequests[targetId] = [];
        if (friendRequests[targetId].includes(uuid)) { p.sendMessage("[red]Заявка уже отправлена!"); return; }
        friendRequests[targetId].push(uuid); saveFriends();
        p.sendMessage("[yellow]Заявка → " + target);
        let tp = Vars.playerGroup.find(function(pl){ return pl.uuid() === targetId; });
        if(tp) tp.sendMessage("[yellow]" + p.name() + " хочет в друзья. /faccept " + p.name());
    }
    if (cmd === "/faccept" && msg.length === 2) {
        let target = msg[1], targetId = null;
        for (let tid in users) { if (users[tid].name === target) { targetId = tid; break; } }
        if (!targetId) return;
        if (!friendRequests[uuid] || !friendRequests[uuid].includes(targetId)) { p.sendMessage("[red]Нет заявки!"); return; }
        friendRequests[uuid] = friendRequests[uuid].filter(function(id){ return id !== targetId; });
        if (!friends[uuid]) friends[uuid] = [];
        if (!friends[targetId]) friends[targetId] = [];
        friends[uuid].push(targetId); friends[targetId].push(uuid); saveFriends();
        p.sendMessage("[green]✅ " + target + " теперь друг!");
        let tp = Vars.playerGroup.find(function(pl){ return pl.uuid() === targetId; });
        if(tp) tp.sendMessage("[green]✅ " + p.name() + " принял заявку!");
    }
    if (cmd === "/fdecline" && msg.length === 2) {
        let target = msg[1], targetId = null;
        for (let tid in users) { if (users[tid].name === target) { targetId = tid; break; } }
        if (!targetId) return;
        if (!friendRequests[uuid] || !friendRequests[uuid].includes(targetId)) { p.sendMessage("[red]Нет заявки!"); return; }
        friendRequests[uuid] = friendRequests[uuid].filter(function(id){ return id !== targetId; }); saveFriends();
        p.sendMessage("[red]Заявка от " + target + " отклонена.");
    }
    if (cmd === "/funfriend" && msg.length === 2) {
        let target = msg[1], targetId = null;
        for (let tid in users) { if (users[tid].name === target) { targetId = tid; break; } }
        if (!targetId) return;
        if (!friends[uuid] || !friends[uuid].includes(targetId)) { p.sendMessage("[red]Не в друзьях!"); return; }
        friends[uuid] = friends[uuid].filter(function(id){ return id !== targetId; });
        if (friends[targetId]) friends[targetId] = friends[targetId].filter(function(id){ return id !== uuid; }); saveFriends();
        p.sendMessage("[red]" + target + " удалён из друзей.");
    }
    if (cmd === "/friends") {
        if (!u.password) return;
        p.sendMessage(ICON_STAR + " ДРУЗЬЯ:");
        if (!friends[uuid] || friends[uuid].length === 0) { p.sendMessage("[yellow]Нет друзей."); return; }
        friends[uuid].forEach(function(fid){
            let fu = users[fid]; if (!fu) return;
            let online = Vars.playerGroup.find(function(pl){ return pl.uuid() === fid; }) != null;
            p.sendMessage("[white]" + fu.name + "[] " + (online ? "[green]🟢[]" : "[gray]🔴[]"));
        });
    }
    if (cmd === "/frequests") {
        if (!u.password) return;
        p.sendMessage(ICON_STAR + " ЗАЯВКИ:");
        if (!friendRequests[uuid] || friendRequests[uuid].length === 0) { p.sendMessage("[yellow]Нет заявок."); return; }
        friendRequests[uuid].forEach(function(fid){
            let fu = users[fid]; if (!fu) return;
            p.sendMessage("[white]" + fu.name + "[] — /faccept " + fu.name);
        });
    }

    if (cmd === "/clancreate" && msg.length === 2) {
        if (!u.password) return;
        let name = msg[1];
        if (clans[name]) { p.sendMessage("[red]Клан уже существует!"); return; }
        clans[name] = { leader: uuid, members: [uuid], chat: [] };
        p.sendMessage("[green]✅ Клан " + name + " создан!");
    }
    if (cmd === "/claninvite" && msg.length === 2) {
        let target = msg[1], targetId = null;
        for (let tid in users) { if (users[tid].name === target && users[tid].password) { targetId = tid; break; } }
        if (!targetId) { p.sendMessage("[red]Игрок не найден!"); return; }
        let clan = null;
        for (let c in clans) { if (clans[c].members.includes(uuid)) { clan = c; break; } }
        if (!clan) { p.sendMessage("[red]Ты не в клане!"); return; }
        if (clans[clan].members.includes(targetId)) { p.sendMessage("[red]Уже в клане!"); return; }
        clans[clan].members.push(targetId);
        p.sendMessage("[green]✅ " + target + " приглашён в " + clan + "!");
        let tp = Vars.playerGroup.find(function(pl){ return pl.uuid() === targetId; });
        if(tp) tp.sendMessage("[yellow]Тебя пригласили в клан " + clan + "!");
    }
    if (cmd === "/clanchat" && msg.length >= 2) {
        let clan = null;
        for (let c in clans) { if (clans[c].members.includes(uuid)) { clan = c; break; } }
        if (!clan) { p.sendMessage("[red]Ты не в клане!"); return; }
        let text = msg.slice(1).join(" ");
        clans[clan].chat.push({ player: p.name(), msg: text });
        clans[clan].members.forEach(function(mid){
            let tp = Vars.playerGroup.find(function(pl){ return pl.uuid() === mid; });
            if(tp) tp.sendMessage("[#00FFFF][Клан " + clan + "] " + p.name() + ": " + text + "[]");
        });
    }
    if (cmd === "/clanleave") {
        for (let c in clans) {
            if (clans[c].members.includes(uuid)) {
                clans[c].members = clans[c].members.filter(function(id){ return id !== uuid; });
                p.sendMessage("[red]Вышел из клана " + c); return;
            }
        }
        p.sendMessage("[red]Ты не в клане!");
    }
    if (cmd === "/clanlist") {
        for (let c in clans) {
            if (clans[c].members.includes(uuid)) {
                p.sendMessage("[gold]⚔️ Клан " + c + "[]");
                clans[c].members.forEach(function(mid){
                    let mu = users[mid];
                    if(mu) p.sendMessage("[white]- " + mu.name + (mid === clans[c].leader ? " [👑]" : "") + "[]");
                });
                return;
            }
        }
        p.sendMessage("[red]Ты не в клане!");
    }

    if (cmd === "/giveskin" && admins.includes(uuid) && msg.length === 2) {
        let skin = msg[1];
        if (!u.skins.includes(skin)) u.skins.push(skin);
        u.equippedSkin = skin;
        applySkin(p, skin);
        p.sendMessage("[green]✅ Скин " + skin + " выдан и надет!");
    }
    if (cmd === "/givemyskin" && admins.includes(uuid) && msg.length === 2) {
        let skin = msg[1];
        if (!u.skins.includes(skin)) u.skins.push(skin);
        u.equippedSkin = skin;
        applySkin(p, skin);
        p.sendMessage("[green]✅ Скин " + skin + " добавлен навсегда!");
    }
    if (cmd === "/endseason" && admins.includes(uuid)) { giveTopRewards(); p.sendMessage("[green]✅ Сезон завершён!"); }
});

// ===== ФУНКЦИИ =====
function showProfile(p) {
    const u = users[p.uuid()];
    let fCount = friends[p.uuid()] ? friends[p.uuid()].length : 0;
    p.sendMessage(ICON_STAR + " ПРОФИЛЬ: " + p.name());
    p.sendMessage(ICON_COIN + " Монеты: " + u.balance + " | " + ICON_FIRE + " Огоньки: " + u.fire);
    p.sendMessage("🗡️ Убийств: " + u.kills + " | 💀 Смертей: " + u.deaths);
    p.sendMessage("🏆 Побед: " + u.wins + " | ⏱️ Часов: " + Math.floor(u.playtime / 3600));
    p.sendMessage("👥 Друзей: " + fCount + " | ⭐ Ранг: " + u.rank);
    p.sendMessage(ICON_BP + " BP: " + (u.battlePass ? "Куплен" : "Нет") + " (" + u.battlePassLevel + "/" + battlePassLevels + ")");
}

function showMainMenu(p) {
    p.sendMessage(ICON_STAR + " ═══ IRON STAR ═══");
    p.sendMessage("/bp /skins /auc /trade /friends /frequests /clanlist /profile /topkills /topmoney /donate");
}

function showAuction(p) {
    if (auction.length === 0) { p.sendMessage("[yellow]Аукцион пуст!"); return; }
    auction.forEach(function(l, i){ p.sendMessage((i+1) + ". " + l.skin + " | " + l.seller + " | " + l.price + " 🔥"); });
}

function showTop(p, field, title) {
    let sorted = Object.entries(users).filter(function(e){ return e[1].password; }).sort(function(a, b){ return b[1][field] - a[1][field]; }).slice(0, 5);
    p.sendMessage(ICON_STAR + " " + title);
    sorted.forEach(function(e, i){ p.sendMessage("[yellow]" + (i+1) + ". " + (e[1].name || "???") + " — " + e[1][field]); });
}

// ===== СТАТИСТИКА =====
Events.on(EventType.UnitDestroyEvent, function(e){
    if (e.unit.isPlayer() && e.unit.getPlayer()) { let v = e.unit.getPlayer().uuid(); if (users[v]) users[v].deaths++; }
    if (e.unit.getKiller() && e.unit.getKiller().isPlayer() && e.unit.getKiller().getPlayer()) {
        let k = e.unit.getKiller().getPlayer().uuid();
        if (users[k]) { users[k].kills++; users[k].wins++; if (users[k].battlePass && users[k].battlePassLevel < battlePassLevels && users[k].kills % 5 === 0) users[k].battlePassLevel++; }
    }
});

Time.runTask(3000, function(){ for (let id in users) { if (users[id].password) users[id].playtime++; } });

Events.on(EventType.BuildSelectEvent, function(e){
    if (!e.builder.isPlayer()) return;
    if (e.tile.build != null && e.tile.build.team !== e.builder.getPlayer().team() && e.tile.build.team !== 0) {
        e.builder.getPlayer().sendMessage("[red]Не ломай чужое!"); e.cancel();
    }
});

Time.runTask(36000, function(){ giveTopRewards(); });

Time.runTask(60, function(){
    let p = Vars.player;
    if(!p) return;
    let u = users[p.uuid()];
    if(!u || !u.password) return;
    try { rpgmod.RPGMod.updateStats(u.fire, u.balance, u.kills, u.wins, u.playtime / 3600, u.rank); } catch(e){}
});