// Il "cervello" di Clawdy: decide cosa dire (in inglese) e quali animazioni fare.
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const rnd = (a, b) => a + Math.random() * (b - a);

const IDLE_LINES = [
  "I have a lot of feelings for a rectangle.", "Do you think pixels dream? I do.", "Plot twist: I'm a very good boy.", "Today's forecast: 100% chance of pixels.",
  "I'd high-five you, but my arms are tiny.", "Sometimes I just stare at the cursor.", "If I had a tail, I'd be wagging it.", "Four legs! It's a lot of legs, honestly.",
  "You and me against the to-do list.", "Are we productive or just busy?", "Whatever you're working on, it's cool.",
  "Just vibing.", "Is it snack time yet?", "I like it here.", "Don't mind me!", "La la la~", "What's next on the list?",
  "I wonder what's behind that window...", "Pixels are my favorite food.", "Did you drink water today?", "Posture check! Sit up straight.",
  "I could do this all day.", "You're doing great!", "Need a hand? I have two. Tiny ones.", "Hmm, hmm, hmm...",
  "I'm basically a very small desk pet.", "Four legs, zero problems.", "Fun fact: I can't cross my arms.", "Blink blink.",
  "Let's ship something today!", "Coffee break?", "Your screen looks great today.", "Boop me if you're bored.",
  "I'm exploring. Don't wait up.", "Nice weather in here. Pixel weather.", "Remember to save your work!", "Tab count: too many?",
  "Wanna hear a joke? I've got none.", "Walking is just falling with style.", "I think I'm getting taller.", "Ooh, shiny cursor!",
];
const IDLE_EMOTES = ['wave', 'stretch', 'lookaround', 'spin', 'bounce3', 'sneeze', 'nod', 'sit'];
const WAKE = ["Huh?! I'm up! I'm up!", "WAH! Who's there?!", "I wasn't sleeping! ...okay I was.", "Five more minutes...!"];
const PET = ["Purr~", "That feels nice...", "Hehe, that tickles!", "More pets, please.", "I love this.", "Aww, thanks!"];
const POKE = ["Hey!", "Boing!", "Wheee!", "Tickles!", "Ta-da!", "Again, again!", "Whoa!"];
const HELD = ["Put me down!", "Wheeeee!", "I can see my house from here!", "Hey, I have legs!"];
const OUCH = ["Ouch!", "I'm fine! I'm fine...", "Landing: 7/10.", "Oof."];
const ONWIN = ["Nice view up here!", "King of the window!", "I climbed this all by myself.", "Whoa, high up!"];
const FALLING = ["Aaaah!", "Nooo~!", "Geronimo!"];
const FAST = ["Whoa! Those fingers are on fire!", "Slow down, speed racer!", "Are you typing a novel?!", "Wow, you type fast!"];
const LONGTYPE = ["You've been typing for ages. Stretch break?", "Hands okay? Wiggle those fingers!", "Marathon typing session!"];
const CLICKS = ["Ow! So many clicks!", "Click click click!", "Is the mouse okay?"];
const MUSIC_ON = ["Ooh, a tune! Let's dance!", "Music! Headphones on!", "Is that a bop? Dance time!"];
const MUSIC_OFF = ["Aww, the music stopped.", "Encore? Encore!"];
const APPS = [
  [/Visual Studio Code|Cursor|IntelliJ|PyCharm|WebStorm|Sublime|Neovim|Vim/i, 'code', ["Coding time! May your builds be green.", "Ooh, code! Don't forget to commit.", "Semicolons are watching you."]],
  [/Claude/i, 'claude', ["Oh, Claude! Say hi from me.", "My famous cousin!", "Claude's busy... I'm the cute one."]],
  [/YouTube/i, 'yt', ["YouTube? Just one video... right?", "Watching videos? Save some for me!", "Ooh, what are we watching?"]],
  [/Netflix|Prime Video|Disney\+|Twitch|Crunchyroll/i, 'tv', ["Show time! Got popcorn?", "Ooh, are we binging something?"]],
  [/Spotify|Apple Music|YouTube Music|Deezer|SoundCloud/i, 'music', ["Music app! Pick something good.", "Ooh, a playlist!"]],
  [/Discord|Slack|Teams|WhatsApp|Telegram|Messenger/i, 'chat', ["Chatting with friends? Say hi for me!", "So many messages!"]],
  [/Word|Excel|PowerPoint|Google Docs|Sheets|Slides|Notion/i, 'work', ["Productivity mode: engaged.", "Spreadsheets... brave of you."]],
  [/PowerShell|Command Prompt|Terminal|cmd\.exe|bash/i, 'term', ["The terminal! Very hacker.", "Black screen, big power."]],
  [/Steam|Minecraft|Fortnite|Valorant|League of Legends|Roblox|Genshin|Counter-Strike|Overwatch/i, 'game', ["Game time! Go get that win!", "Can I play too? I'm small.", "Don't rage quit!"]],
  [/GitHub/i, 'gh', ["GitHub! My home sweet home.", "Star the repo! Please?"]],
  [/Photoshop|Figma|Illustrator|Blender|Canva/i, 'art', ["Ooh, making art!", "Pixels! My people."]],
  [/Chrome|Firefox|Edge|Brave|Opera|Safari|Vivaldi/i, 'web', ["Browsing the web, huh?", "So many tabs...", "Down the rabbit hole we go!"]],
  [/File Explorer|Explorer/i, 'files', ["Rummaging through files?", "Folders in folders in folders..."]],
  [/Notepad/i, 'note', ["Quick note? Classic.", "Plain text is the best text."]],
];

const NOTIFS = [
  [/WhatsApp/i, 'WhatsApp'], [/Telegram/i, 'Telegram'], [/Discord/i, 'Discord'], [/Slack/i, 'Slack'], [/Teams/i, 'Teams'],
  [/Signal/i, 'Signal'], [/Messenger|Facebook/i, 'Messenger'], [/Instagram/i, 'Instagram'], [/Outlook|Mail|Gmail/i, 'your mail'],
  [/Calendar/i, 'your calendar'], [/Spotify/i, 'Spotify'], [/Steam/i, 'Steam'], [/Twitch/i, 'Twitch'], [/Security|Defender/i, 'Windows Security'],
  [/Update/i, 'Windows Update'], [/Reminder|Alarm|Timer/i, 'a reminder'],
];
const NOTIF_GENERIC = ["Ding! A notification!", "Psst, you got a notification.", "Something just popped up!", "Uh, a notification! Fancy."];
const ACT_START = {
  skate: ["Skate time!", "Watch this, I'm gonna shred the taskbar!", "Wheeeee! Rolling!", "Tony Hawk, eat your heart out."],
  read: ["Shh, I'm reading.", "Time for a good book.", "Chapter 3... ooh, plot twist!"],
  fish: ["Gone fishing!", "The taskbar is surprisingly full of fish.", "Patience... patience..."],
  juggle: ["Look, I can juggle!", "Three balls, zero problems.", "Don't distract me!"],
  coffee: ["Coffee break!", "Sipping very important coffee.", "Mmm. Pixel roast."],
  jacks: ["Workout time!", "Feel the burn!", "One, two, three, four!"],
  moonwalk: ["Smooth.", "Watch my moves.", "Is this thing on? *moonwalks*"],
  chase: ["Is that a cursor?! I'm gonna get it!", "Ooh, shiny! Gotta catch it!", "Come here, little cursor!"],
};
const ACT_END = { skate: ["Phew! That was fun.", "Nailed it. Mostly."], juggle: ["Ta-da! ...mostly.", "And I only dropped zero."], read: ["The End. Great book."], fish: ["Nothing today. Still a great day!", "Maybe next time, fish."], coffee: ["Ahh. Recharged."], jacks: ["Phew! Gains!", "Okay, that's enough exercise."], moonwalk: ["Thank you, thank you."], chase: [] };
const CAUGHT = ["Gotcha! ...wait, where'd it go?", "Pounce! Missed. Next time!", "Almost had it!"];
const OLLIE = ["Ollie!", "Kickflip!", "Woo!", "Boom!"];
const BORED = ["I'm bored...", "Anyone there?", "*sigh* So quiet.", "Hello? Is this thing on?", "Nothing to do... what to do?"];
const DIZZY = ["Okay okay, I'm dizzy!", "Stars! I see stars!", "Easy there, I'm fragile!"];
const NIGHT = ["It's really late. Maybe sleep?", "Night owl mode: on.", "Don't forget to rest, okay?"];
const WEEKDAY = { 1: ["Ugh, Monday. You've got this!"], 5: ["It's Friday! Almost there!"], 6: ["Weekend! What's the plan?"], 0: ["Lazy Sunday vibes."] };
const SEASON = (d) => {
  const m = d.getMonth() + 1, day = d.getDate();
  if (m === 12 && day >= 24 && day <= 26) return "Merry Christmas! Pixel hugs for you.";
  if (m === 12 && day === 31) return "Last day of the year! Big things ahead.";
  if (m === 1 && day === 1) return "Happy New Year! Let's make it a good one.";
  if (m === 10 && day === 31) return "Happy Halloween! Boo! ...did I scare you?";
  if (m === 2 && day === 14) return "Happy Valentine's Day! You're my favorite human.";
  return null;
};
// Frasi composte a pezzi (apertura + corpo + coda, ognuno opzionale) per non ripetersi mai uguali
const pickOr = (a, p = 0.5) => (Math.random() < p ? pick(a) : '');
function composeNotify(name, plural) {
  const open = pickOr(['Uh,', 'Ooh,', 'Psst,', 'Hey,', 'Oh!', 'Ding!', 'Look!', 'Heads up:', 'Ahem,'], 0.8);
  const body = plural
    ? pick([`a notification from ${name}`, `${name} just pinged you`, `${name} wants your attention`, `something from ${name}`, `${name} has news`])
    : pick([`a message from ${name}`, `${name} just pinged you`, `${name} is calling you`, `${name} wants you`, `new stuff from ${name}`, `somebody's poking you on ${name}`]);
  const tail = pickOr([' Peek at it?', " Might be important!", ' Or spam. Who knows.', " Go on, I'll wait.", ' I\'m nosy, tell me later!', ' Pretty sure it can wait... or not.', ' Ooh, mystery.'], 0.55);
  const s = `${open} ${body}!${tail}`.trim().replace(/\s+/g, ' ');
  return s.charAt(0).toUpperCase() + s.slice(1);
}
function composeFall() {
  const a = pick(['Ouch', 'Oof', 'Ow', 'Whoa', 'Eek', 'Yikes', 'Oh no', 'Aaah', 'Hey']);
  const b = pickOr(["the notification ditched me", 'that was my seat', 'rude', 'I was using that', 'gravity is not my friend', 'I meant to do that', 'no warning, huh', "that's what I get", 'landing: 6 out of 10', 'my pixels!', 'it left without me'], 0.75);
  return (a + (b ? ', ' + b : '') + pick(['!', '...', '!', '!!'])).replace(/\s+/g, ' ');
}
function composeHit(by) {
  const a = pick(['Ouch!', 'Oof!', 'Ow!', 'Waaah!', 'Hey!', 'Ack!', 'Yeouch!']);
  const b = by === 'start'
    ? pickOr(['The Start menu bonked me!', 'Watch where you open that!', 'It came out of nowhere!', 'Start menu, really?', 'I was standing there!'], 0.8)
    : pickOr(['The notification slammed into me!', 'That thing hits hard!', 'Rude entrance!', 'I did not see that coming!', 'A little warning next time?', 'Right in the pixels!'], 0.8);
  return (a + ' ' + b).trim();
}
const CHAT_RANGE = { chatty: [20, 50], normal: [45, 100], quiet: [120, 240] };

class Brain {
  constructor(say, emote) {
    this.say = say; this.emote = emote; this.chat = 'normal';
    this.cool = {}; this.untilIdle = rnd(8, 20); this.nextEmote = rnd(10, 25);
    this.keys = []; this.clicks = []; this.typingSince = 0; this.lastKey = 0; this.lastApp = null; this.track = ''; this.playing = false;
    this.t = 0; this.hour = new Date().getHours(); this.busy = 0; this.pokes = []; this.pets = 0; this.hoursTogether = 0;
  }
  setChat(c) { this.chat = c; this.untilIdle = rnd(8, 20); }
  quiet() { return this.chat === 'silent'; }
  ok(key, secs) { if (this.t < (this.cool[key] || 0)) return false; this.cool[key] = this.t + secs; return true; }
  speak(text, emote, prio) {
    if (this.quiet()) { if (emote) this.emote(emote); return; }
    if (!prio && this.t < this.busy) return;
    this.busy = this.t + 2 + text.length * 0.055 + 1;
    this.say(text, emote);
  }

  start() {
    const h = new Date().getHours();
    const g = h < 5 ? "Up so late? Hi!" : h < 12 ? "Good morning!" : h < 18 ? "Good afternoon!" : "Good evening!";
    setTimeout(() => this.speak(g + " I'm Clawdy.", 'wave', true), 2500);
  }

  event(name, d = {}) {
    const now = Date.now() / 1000;
    switch (name) {
      case 'key': {
        this.keys.push(now); this.keys = this.keys.filter((t) => now - t < 3);
        if (now - this.lastKey > 8) this.typingSince = now;
        this.lastKey = now;
        if (this.keys.length >= 24 && this.ok('fast', 90)) this.speak(pick(FAST), 'surprise');
        if (now - this.typingSince > 240 && this.ok('long', 600)) this.speak(pick(LONGTYPE), 'stretch');
        break;
      }
      case 'click':
        this.clicks.push(now); this.clicks = this.clicks.filter((t) => now - t < 2);
        if (this.clicks.length >= 8 && this.ok('clicks', 60)) this.speak(pick(CLICKS), 'shake');
        break;
      case 'activity': { const l = ACT_START[d.name]; if (l && this.ok('act', 25)) this.speak(pick(l), null, true); break; }
      case 'activityEnd': {
        if (d.reason === 'caught') { this.speak(pick(CAUGHT), 'laugh', true); break; }
        const l = ACT_END[d.name]; if (l && l.length && Math.random() < 0.7) this.speak(pick(l), d.name === 'jacks' ? 'sigh' : 'nod');
        break;
      }
      case 'ollie': if (Math.random() < 0.3 && this.ok('ollie', 8)) this.speak(pick(OLLIE), null, true); break;
      case 'bored': if (this.ok('bored', 90)) this.speak(pick(BORED), pick(['sigh', 'lookaround', 'sit']), true); break;
      case 'wake': this.speak(pick(WAKE), null, true); break;
      case 'petted':
        this.pets++;
        if (this.pets === 8) this.speak("You really like petting me, huh? I'm not complaining.", 'love', true);
        else if (this.ok('pet', 6)) this.speak(pick(PET), 'love', true);
        break;
      case 'poked': {
        this.pokes.push(this.t); this.pokes = this.pokes.filter((x) => this.t - x < 30);
        if (this.pokes.length >= 7 && this.ok('dizzy', 40)) { this.pokes = []; this.speak(pick(DIZZY), 'dizzy', true); }
        else this.speak(pick(POKE), d.emote, true);
        break;
      }
      case 'held': if (this.ok('held', 8)) this.speak(pick(HELD), null, true); break;
      case 'landed':
        if (d.impact > 1100 && this.ok('ouch', 5)) this.speak(pick(OUCH), 'shake', true);
        else if (d.onWindow && this.ok('onwin', 45)) this.speak(pick(ONWIN), 'cheer');
        break;
      case 'falling': if (this.ok('fall', 30)) this.speak(pick(FALLING), null); break;
      case 'notify': {
        if (!this.ok('notify', 4)) break;
        const m = NOTIFS.find((n) => n[0].test(d.text || ''));
        if (!m) { this.speak(pick(NOTIF_GENERIC), pick(['lookaround', 'surprise', null]), true); break; }
        const name = m[1];
        this.speak(composeNotify(name, /^(a |your )/.test(name)), pick(['surprise', 'lookaround', 'nod', 'wave', null]), true);
        break;
      }
      case 'knocked': if (this.ok('knocked', 6)) this.speak(composeHit(d.by), pick(['dizzy', 'shake', 'surprise']), true); break;
      case 'toastFall': if (Math.random() < 0.65 && this.ok('toastFall', 10)) this.speak(composeFall(), pick(['shake', 'dizzy', 'sigh', 'laugh', null]), true); break;
      case 'toastLand': if (Math.random() < 0.3 && this.ok('toastLand', 20)) this.speak(pick(["Nice seat!", "Front row!", "Surfing the notification!", "Hold on tight...", "Wheee, it's moving!", "Best view ever."]), null); break;
      case 'fg': {
        const title = d.title || '';
        const m = APPS.find((a) => a[0].test(title));
        const key = m ? m[1] : null;
        if (key && key !== this.lastApp && this.ok('app', 50) && Math.random() < 0.6) this.speak(pick(m[2]), 'nod');
        if (key) this.lastApp = key;
        break;
      }
      case 'music': {
        const { playing, title, artist } = d;
        if (playing && !this.playing && this.ok('musicOn', 30)) this.speak(pick(MUSIC_ON), 'cheer', true);
        if (!playing && this.playing && this.ok('musicOff', 30)) this.speak(pick(MUSIC_OFF), null);
        this.playing = playing;
        const tk = `${artist}|${title}`;
        if (playing && title && tk !== this.track) {
          this.track = tk;
          if (Math.random() < 0.75 && this.ok('track', 20)) {
            const a = artist || 'this one';
            this.speak(pick([`♪ "${title}" — nice pick!`, `Ooh, ${a}! Good taste.`, `"${title}"! This one's a bop.`, `${a}? I'm not complaining.`, `Turn it up! ♪ ${a}!`]), 'bounce3', true);
          }
        }
        break;
      }
    }
  }

  tick(dt, ctx) {
    this.t += dt;
    const awake = ctx.state === 'idle' || ctx.state === 'walk';
    if (this.chat !== 'silent' && CHAT_RANGE[this.chat]) {
      this.untilIdle -= dt;
      if (this.untilIdle <= 0 && awake) {
        const [a, b] = CHAT_RANGE[this.chat]; this.untilIdle = rnd(a, b);
        const h = new Date().getHours();
        if (h !== this.hour && Math.random() < 0.6) { this.hour = h; this.speak(`It's ${h % 12 || 12} ${h < 12 ? 'AM' : 'PM'}. Water break?`, 'nod'); }
        else this.speak(pick(IDLE_LINES), ctx.state === 'idle' ? pick(IDLE_EMOTES) : null);
      }
    }
    // personalità: giorni, stagioni, notte, tempo passato insieme
    this.sinceStart = (this.sinceStart || 0) + dt;
    if (this.sinceStart > 3600 * (this.hoursTogether + 1)) { this.hoursTogether++; this.speak(`We've been hanging out for ${this.hoursTogether} hour${this.hoursTogether > 1 ? 's' : ''}! Best company.`, 'cheer'); }
    if (!this.spoke && this.sinceStart > 40 && awake) {
      this.spoke = true; const d = new Date(), sl = SEASON(d), wd = WEEKDAY[d.getDay()];
      if (sl) this.speak(sl, 'cheer'); else if (wd && Math.random() < 0.6) this.speak(pick(wd), 'nod');
    }
    const hh = new Date().getHours();
    if ((hh >= 23 || hh < 5) && awake && this.ok('night', 1500)) this.speak(pick(NIGHT), 'sigh');
    this.nextEmote -= dt;
    if (this.nextEmote <= 0) {
      this.nextEmote = rnd(14, 35);
      if (ctx.state === 'idle' && !ctx.dancing) this.emote(pick(IDLE_EMOTES));
    }
  }
}

module.exports = { Brain, APPS };
