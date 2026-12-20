// Il "cervello" di Clawdy: decide cosa dire (in inglese) e quali animazioni fare.
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const rnd = (a, b) => a + Math.random() * (b - a);

const IDLE_LINES = [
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
const CHAT_RANGE = { chatty: [20, 50], normal: [45, 100], quiet: [120, 240] };

class Brain {
  constructor(say, emote) {
    this.say = say; this.emote = emote; this.chat = 'normal';
    this.cool = {}; this.untilIdle = rnd(8, 20); this.nextEmote = rnd(10, 25);
    this.keys = []; this.clicks = []; this.typingSince = 0; this.lastKey = 0; this.lastApp = null; this.track = ''; this.playing = false;
    this.t = 0; this.hour = new Date().getHours(); this.busy = 0;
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
      case 'wake': this.speak(pick(WAKE), null, true); break;
      case 'petted': if (this.ok('pet', 6)) this.speak(pick(PET), 'love', true); break;
      case 'poked': this.speak(pick(POKE), d.emote, true); break;
      case 'held': if (this.ok('held', 8)) this.speak(pick(HELD), null, true); break;
      case 'landed':
        if (d.impact > 1100 && this.ok('ouch', 5)) this.speak(pick(OUCH), 'shake', true);
        else if (d.onWindow && this.ok('onwin', 45)) this.speak(pick(ONWIN), 'cheer');
        break;
      case 'falling': if (this.ok('fall', 30)) this.speak(pick(FALLING), null); break;
      case 'notify': {
        if (!this.ok('notify', 4)) break;
        const m = NOTIFS.find((n) => n[0].test(d.text || ''));
        if (!m) { this.speak(pick(NOTIF_GENERIC), 'lookaround', true); break; }
        const name = m[1];
        const lines = /^(a |your )/.test(name)
          ? [`Uh, a notification from ${name}!`, `Ooh, ${name} wants your attention!`, `Ding! It's ${name}.`]
          : [`Uh, a message from ${name}!`, `Ooh, ${name} is calling you!`, `Ding! ${name} says hi.`, `A ${name} notification! Peek at it?`];
        this.speak(pick(lines), pick(['surprise', 'lookaround', 'nod']), true);
        break;
      }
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
    this.nextEmote -= dt;
    if (this.nextEmote <= 0) {
      this.nextEmote = rnd(14, 35);
      if (ctx.state === 'idle' && !ctx.dancing) this.emote(pick(IDLE_EMOTES));
    }
  }
}

module.exports = { Brain, APPS };
