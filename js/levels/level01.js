/*
 * LIVELLO 1 — Il raccordo è intasato e il navigatore manda Ennio per le vie
 * interne, che non conosce. Deve arrivare in ufficio alle 9:00 in punto.
 * In una delle vie del percorso c'è una manifestazione che blocca la strada.
 *
 * Ennio è in auto: può stare solo su strade e strisce (`drivable`).
 * Strade larghe 2 caselle, a due corsie (si guida a destra).
 * La freccia del navigatore indica la strada più breve per l'ufficio.
 * Ostacoli: manifestazione e lavori in corso bloccano la strada (il navigatore
 * li scopre avvicinandosi); le buche fermano Ennio un attimo; le altre
 * macchine fanno la coda (da dietro non si passa) e uno scontro di fronte o
 * di lato toglie una vita; passare col rosso toglie una vita e il vigile fa
 * la multa. Alcune vie sono a senso unico (contromano non si entra); alcune
 * sono ZTL: entrarci toglie 2 vite, e il navigatore ci passa dentro.
 * Contromano: l'auto non entra, il vigile fa la multa e si perde una vita.
 * Con una deviazione: sosta al bar (maritozzo con la panna) o in rosticceria
 * (supplì): +1 vita, una volta per locale, massimo 5.
 * Ritardo: fino a 5 minuti si arriva con la ramanzina del capo;
 * oltre, ramanzina più forte e game over.
 *
 * VALORI PROVVISORI (da confermare): disegno del labirinto, nome del livello,
 * orario di partenza, velocità dell'orologio, testi, numero di cantieri,
 * buche, macchine e semafori, durata dello stop sulla buca, durata di verde
 * e giallo, velocità delle macchine, dopo uno scontro si resta sul posto,
 * il gioco si ferma mentre il vigile fa la multa, comportamento del
 * navigatore alla scoperta dei blocchi, quali vie sono a senso unico o ZTL,
 * testi delle multe, durata della sosta nei locali (js/world/entityTypes.js).
 *
 * LEGENDA MAPPA (vedi js/world/tiles.js e js/world/entityTypes.js)
 *   = strada   # palazzi   C manifestazione (gente in piazza con le bandiere)
 *   W lavori in corso      o buca      a macchina del traffico
 *   S semaforo (casella in alto a sinistra dell'incrocio)
 *   B bar (maritozzo con la panna, +1 vita)   Y rosticceria (supplì, +1 vita)
 *   U ufficio (palazzo con la scritta)   P partenza di Ennio
 *   E arrivo: la strada davanti al portone dell'ufficio
 */
export default {
  name: 'LE VIE INTERNE', // provvisorio
  intro: [
    'IL RACCORDO È INTASATO DAL TRAFFICO.',
    'IL NAVIGATORE DICE DI PASSARE PER LE VIE INTERNE.',
    'ENNIO NON LE CONOSCE, MA SI FIDA DEL NAVIGATORE.',
    'IN UFFICIO DEVE ARRIVARE ALLE 9:00 IN PUNTO.',
    'FERMATI AL BAR O IN ROSTICCERIA PER RICARICARE LE VITE.',
  ],

  music: 'sorassunta', // "Sora Assunta" (assets/sounds/soraassunta.mp3)
  player: { vehicle: 'car' },
  drivable: ['road', 'crosswalk'],
  keepRight: true,   // nei tratti dritti si tiene la destra: contromano = multa (provvisorio)
  respawnOnHit: false,
  // l'arrivo copre tutto il tratto di strada (2x2) davanti al portone, in entrambe le corsie
  markers: { E: { kind: 'entrance', hitbox: { ox: 0, oy: 0, w: 32, h: 32 } } },    // provvisorio: dopo uno scontro Ennio resta dov'è

  navigator: {
    target: 'entrance',
    cell: 2,                     // strade larghe 2: la freccia ragiona per tratti di strada
    unknown: ['crowd', 'works'], // il navigatore non conosce manifestazione e cantieri
    discoverDistance: 3,         // li scopre quando Ennio arriva a 3 caselle
    discoverSound: { works: 'jackhammer', crowd: 'crowd' }, // suono del primo messaggio
    discoverText: {
      crowd: ['MANIFESTAZIONE: STRADA BLOCCATA!', 'IL NAVIGATORE RICALCOLA...'],
      works: ['LAVORI IN CORSO: STRADA BLOCCATA!', 'IL NAVIGATORE RICALCOLA...'],
    },
  },

  traffic: {
    speed: 40,   // provvisorio: pixel al secondo (Ennio va a 72)
    green: 4,    // provvisorio: secondi di verde per direzione
    yellow: 1,   // provvisorio: secondi di giallo
    seed: 7,     // il traffico parte sempre allo stesso modo
  },
  fineDuration: 2.5, // provvisorio: secondi del riquadro della multa (gioco fermo)

  // Sensi unici: vie (celle di 2x2 caselle: colonna = x / 2, riga = y / 2) e direzione consentita.
  // Contromano non si entra; il navigatore li rispetta.
  oneWay: [
    { cells: [[11, 10], [11, 11], [11, 12]], dir: 'down' },
    { cells: [[14, 15], [15, 15], [16, 15]], dir: 'right' },
    { cells: [[4, 9], [5, 9], [6, 9]], dir: 'left' },
    { cells: [[17, 4], [17, 5], [17, 6]], dir: 'up' },
    { cells: [[21, 6], [21, 7], [21, 8]], dir: 'down' },
    { cells: [[21, 10], [21, 11], [21, 12]], dir: 'up' },
  ],

  // Striscia continua (celle 2x2): non si scavalca. Altrove la mezzeria è tratteggiata
  // e si può passare nell'altra corsia (inversione, piazzole di bar e rosticceria).
  // Provvisorio: i 2 tratti prima di ogni semaforo, per non saltare la coda,
  // tranne i tratti con una buca (13, 4) e (12, 7), che si deve poter scansare,
  // e (13, 7), davanti alla manifestazione: lì si deve poter fare inversione
  // (il gioco comunque toglie da solo la striscia prima di ogni vicolo cieco).
  solidLine: [
    [12, 3], [11, 3],                          // semaforo (13, 3)
    [10, 7], [11, 6],                          // semaforo (11, 7)
    [7, 10], [7, 8],                           // semaforo (7, 9)
    [4, 13], [3, 13], [5, 14], [5, 12],        // semaforo (5, 13)
    [12, 13], [10, 13], [11, 14],              // semaforo (11, 13)
  ],

  // Vie ZTL: entrarci costa 2 vite. Il navigatore non le conosce e ci passa dentro.
  ztl: [
    { cells: [[10, 13]] },
    { cells: [[2, 13], [3, 13], [4, 13]] },
  ],

  clock: {
    start: '08:45',       // provvisorio
    deadline: '09:00',
    grace: 5,             // minuti di ritardo tollerati (con ramanzina)
    secondsPerMinute: 4,  // modalità DIFFICILE: secondi reali per minuto di gioco (15 min = 1 minuto reale)
    easy: { secondsPerMinute: 6 }, // provvisorio: modalità FACILE, tempo più dilatato (15 min = 1:30 reali)
  },

  // Immagini del capo nelle schermate finali (SPRITES.bossScenes in js/gfx/sprites.js):
  // in tempo cordiale (Ennio sorride), in ritardo irritato, oltre i 5 minuti
  // arrabbiatissimo (Ennio a testa china).
  pictures: { onTime: 'cordial', late: 'mild', tooLate: 'angry' },

  texts: {
    late: ['IL CAPO TI FA LA RAMANZINA.'],
    tooLate: ['IL CAPO TI FA UNA RAMANZINA', 'ANCORA PIÙ FORTE'],
    tooLateBanner: 'PIÙ DI 5 MINUTI DI RITARDO!',
    fine: ['MULTA!', 'PASSAGGIO COL ROSSO', '-1 VITA'],
    crash: 'SCONTRO! -1 VITA',
    ztl: 'VARCO ZTL! -2 VITE',
    wrongWay: ['MULTA!', 'CONTROMANO', '-1 VITA'],
    noLivesBanner: 'NIENTE PIÙ VITE!',
  },

  map: [
    '##############################################',
    '##############################################',
    '##======##======##========B=================##',
    '##P=====##======##==========================##',
    '######==##==##==##################==##==##==##',
    '######==##==##o=##################==##==##==##',
    '##==##======##============S=WW==##==========##',
    '##==##===o==##==============WW==##==========##',
    '##==######################==##==##a=##==######',
    '##==######################o=##==##==##==######',
    '##======a===##======Y=======##==##==##==a===##',
    '##==========##==============##==##==##======##',
    '##==##########==##==##==####CC==##==######==##',
    '##==##########==##==##==####CC==##==######==##',
    '##==##==========##====S=o===CC======##==##==##',
    '##==##==========##==========CC======##==##==##',
    '##==##==######==############CC####a=##a=##a=##',
    '##==##==######==############CC####==##==##==##',
    '##a=##========S=##======##=====B====##======##',
    '##==##==========##======##==========##======##',
    '##==##########==##==##==##==##==##==##==##==##',
    '##==##########==##==##==##==##==##==##==##==##',
    '##==a===B=======WW==##a=##==============##==##',
    '##==============WW==##==##==============##==##',
    '##==######==######==##==##########==##==##a=##',
    '##==######==######==##==##########==##==##==##',
    '##========S=##========S=========Y===##======##',
    '##==========##======================##======##',
    '##########a=######==##a=##==######==##UU##==##',
    '##########==######==##==##==######==##UU##==##',
    '##======a======Ya===##================E=====##',
    '##==================##======================##',
    '##############################################',
    '##############################################',
  ],

  missions: [
    { type: 'reach', target: 'entrance', text: 'ARRIVA IN UFFICIO ALLE 9:00' },
  ],
};
