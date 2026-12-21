// Kamar Lentera Terakhir — pure puzzle logic (no DOM), importable from Node for tests.
// Chain: rug -> brass key -> desk drawer -> battery + note -> UV lantern ->
// painting reveals safe code -> safe -> silver key + gear -> install gear ->
// turn dial to the rune -> silver key opens the iron door. Candle timer = lose.

export const SAFE_CODE = '2741';
export const DIAL_TARGET = 3; // dial positions 0..7, rune sits at 3
export const TIME_LIMIT = 300; // five minutes of candlelight

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createGame(seed = 1) {
  return {
    seed,
    phase: 'playing', // playing | won | lost
    timeLeft: TIME_LIMIT,
    inventory: [], // brassKey, battery, note, silverKey, gear
    flags: {
      rugLifted: false, drawerOpen: false, lanternLit: false,
      codeRevealed: false, safeOpen: false, gearInstalled: false,
      dialAligned: false, doorOpen: false, noteRead: false,
    },
    dialPos: 0,
    wrongCodes: 0,
    hintsUsed: 0,
    moves: 0,
    message: 'Badai mengunci pintu besi dari luar. Lilinmu hanya bertahan lima menit — cari jalan keluar!',
  };
}

const has = (s, item) => s.inventory.includes(item);
function give(s, item) { if (!has(s, item)) s.inventory.push(item); }
function take(s, item) { s.inventory = s.inventory.filter((i) => i !== item); }
function done(s, message, sfx = 'click') { s.message = message; return { ok: true, message, sfx }; }
function fail(s, message, sfx = 'locked') { s.message = message; return { ok: false, message, sfx }; }

export function interact(s, hotspot) {
  if (s.phase !== 'playing') return fail(s, s.phase === 'won' ? 'Kau sudah bebas!' : 'Lilin padam. Tekan R untuk mencoba lagi.');
  s.moves += 1;
  switch (hotspot) {
    case 'rug': {
      if (s.flags.rugLifted) return done(s, 'Di bawah keset hanya debu dan bekas kunci kuningan.');
      s.flags.rugLifted = true; give(s, 'brassKey');
      return done(s, 'Di bawah keset: kunci kuningan kecil! Penjaga lama menyembunyikannya di depan mata.', 'key');
    }
    case 'plant':
      return done(s, 'Tanaman layu di pot retak. Tanahnya kering — tidak ada apa-apa di sini.');
    case 'desk': {
      if (s.flags.drawerOpen) return done(s, 'Laci kosong, hanya bau kertas tua dan minyak lampu.');
      if (!has(s, 'brassKey')) return fail(s, 'Laci meja terkunci. Lubang kuncinya kecil dan berwarna kuningan.');
      s.flags.drawerOpen = true; give(s, 'battery'); give(s, 'note');
      return done(s, 'Kunci kuningan membuka laci: baterai dan catatan penjaga lama!', 'unlock');
    }
    case 'note': {
      if (!has(s, 'note')) return fail(s, 'Belum ada catatan di tanganmu.');
      s.flags.noteRead = true;
      return done(s, 'Catatan: "Lentera UV mengungkap yang disembunyikan lukisan. Roda gigi untuk pintu, putar dial ke rune bercahaya."');
    }
    case 'lantern': {
      if (s.flags.lanternLit) return done(s, 'Lentera UV menyala ungu, siap menyorot lukisan di dinding.');
      if (!has(s, 'battery')) return fail(s, 'Lentera UV mati — kompartemen baterainya kosong.');
      take(s, 'battery'); s.flags.lanternLit = true;
      return done(s, 'Baterai terpasang. Lentera menyala ungu — sinar UV! Sorot sesuatu yang mencurigakan.', 'power');
    }
    case 'painting': {
      if (s.flags.codeRevealed) return done(s, `Di bawah sinar UV lukisan mercusuar menyembunyikan angka: ${SAFE_CODE}.`);
      if (!s.flags.lanternLit) return done(s, 'Lukisan mercusuar tua. Catnya retak… seolah ada sesuatu di baliknya, tapi gelap.');
      s.flags.codeRevealed = true;
      return done(s, `Sinar UV mengungkap angka bercahaya di lukisan: ${SAFE_CODE}! Petunjuk itu selama ini di depan mata.`, 'reveal');
    }
    case 'safe': {
      if (s.flags.safeOpen) return done(s, 'Brankas terbuka dan kosong. Kunci perak dan roda gigi sudah di tanganmu.');
      return done(s, 'Brankas baja dengan keypad 4 digit. Masukkan kode dari lukisan.', 'keypad');
    }
    case 'books':
      return done(s, 'Buku log mercusuar: "…badai ketiga, pintu besi macet lagi…" Tidak ada kode di sini.');
    case 'clock':
      return done(s, 'Jam dinding berhenti pukul 07.41 — saat listrik padam. Jarumnya tidak bergerak.');
    case 'window':
      return done(s, 'Badai mengamuk di luar. Jendela berjeruji besi — bukan jalan keluar.');
    case 'candle':
      return done(s, `Api lilin menari. Kira-kira ${Math.ceil(s.timeLeft / 60)} menit lagi sebelum gelap total.`);
    case 'gearSlot': {
      if (s.flags.gearInstalled) return done(s, 'Roda gigi terpasang rapi. Sekarang putar dial pintu ke rune bercahaya.');
      if (!has(s, 'gear')) return fail(s, 'Mekanisme pintu kehilangan satu roda gigi. Dial-nya tidak bisa berputar.');
      take(s, 'gear'); s.flags.gearInstalled = true;
      return done(s, 'Roda gigi terpasang dengan bunyi klik memuaskan. Dial pintu kini bisa diputar!', 'gear');
    }
    case 'dial': {
      if (!s.flags.gearInstalled) return fail(s, 'Dial macet total — mekanismenya kehilangan roda gigi.');
      if (s.flags.dialAligned) return done(s, 'Dial sudah sejajar dengan rune bercahaya. Gembok kedua terbuka.');
      return turnDial(s);
    }
    case 'door': {
      if (s.flags.doorOpen) return done(s, 'Pintu terbuka. Udara badai terasa seperti kebebasan.');
      if (!has(s, 'silverKey')) return fail(s, 'Pintu besi dengan tiga pengunci: gembok perak, dial roda gigi, dan palang baja. Butuh kunci perak.');
      if (!s.flags.dialAligned) return fail(s, 'Kunci perak masuk, tapi palang baja masih ditahan dial yang belum sejajar dengan rune.');
      s.flags.doorOpen = true; s.phase = 'won';
      return done(s, 'Klik… KREK! Pintu besi terbuka. Kau kabur dari Kamar Lentera sebelum lilin padam!', 'win');
    }
    default:
      return done(s, 'Tidak ada apa-apa di situ.');
  }
}

export function enterCode(s, digits) {
  if (s.phase !== 'playing') return fail(s, 'Permainan sudah berakhir.');
  if (s.flags.safeOpen) return done(s, 'Brankas sudah terbuka.');
  if (String(digits) === SAFE_CODE) {
    s.flags.safeOpen = true; give(s, 'silverKey'); give(s, 'gear');
    return done(s, 'Bip-bip… KLAK! Brankas terbuka: kunci perak dan roda gigi baja!', 'unlock');
  }
  s.wrongCodes += 1;
  return fail(s, 'Kode salah. Keypad berkedip merah dan brankas bergetar menolak.', 'error');
}

export function turnDial(s) {
  if (!s.flags.gearInstalled) return fail(s, 'Dial macet — pasang roda gigi dulu.');
  s.dialPos = (s.dialPos + 1) % 8;
  if (s.dialPos === DIAL_TARGET) {
    s.flags.dialAligned = true;
    return done(s, 'Dial berhenti tepat di rune bercahaya. Palang baja bergeser — gembok kedua terbuka!', 'unlock');
  }
  return done(s, `Dial berputar… posisi ${s.dialPos} dari 8. Rune bercahaya ada di posisi ${DIAL_TARGET}.`, 'dial');
}

export function tick(s, seconds) {
  if (s.phase !== 'playing') return s.phase;
  s.timeLeft -= seconds;
  if (s.timeLeft <= 0) {
    s.timeLeft = 0; s.phase = 'lost';
    s.message = 'Lilin padam. Gelap total — kau terkunci di Kamar Lentera. Tekan R untuk mencoba lagi.';
  }
  return s.phase;
}

export function objective(s) {
  if (s.phase === 'won') return 'Bebas! Kau kabur sebelum lilin padam.';
  if (s.phase === 'lost') return 'Terkunci dalam gelap. Tekan R untuk ulang.';
  if (!s.flags.rugLifted) return 'Cari kunci yang disembunyikan di ruangan ini.';
  if (!s.flags.drawerOpen) return 'Buka laci meja dengan kunci kuningan.';
  if (!s.flags.lanternLit) return 'Nyalakan lentera UV dengan baterai dari laci.';
  if (!s.flags.codeRevealed) return 'Sorot lukisan mercusuar dengan lentera UV.';
  if (!s.flags.safeOpen) return 'Masukkan kode lukisan ke keypad brankas.';
  if (!s.flags.gearInstalled) return 'Pasang roda gigi ke mekanisme pintu besi.';
  if (!s.flags.dialAligned) return `Putar dial pintu ke rune bercahaya (posisi ${DIAL_TARGET}).`;
  return 'Buka pintu besi dengan kunci perak!';
}

export function hint(s) {
  s.hintsUsed += 1;
  return objective(s);
}

// Deterministic screenshot states (?shot=...&seed=1).
export function shotState(name, seed = 1) {
  const s = createGame(seed);
  if (name === 'start') return s;
  interact(s, 'rug'); interact(s, 'desk'); interact(s, 'lantern'); interact(s, 'painting');
  s.timeLeft = 247;
  if (name === 'play') return s;
  if (name === 'keypad') { s.message = 'Keypad brankas: masukkan 4 digit dari lukisan.'; return s; }
  if (name === 'end') {
    enterCode(s, SAFE_CODE); interact(s, 'gearSlot');
    while (!s.flags.dialAligned) turnDial(s);
    interact(s, 'door'); s.timeLeft = 132;
    return s;
  }
  return s;
}
