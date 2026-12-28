/*
 * Curation for photography.html — edit this file to change what hangs where.
 * Photos are referenced as "<collection>/<file>.jpg", matching
 * assets/images/photography/<collection>/ (built by scripts/build_photo_assets.py).
 *
 * Titles and season placements marked "guess" were chosen by eye from the pictures:
 * rename / move them freely.
 */
window.PHOTOGRAPHY = {

  /* ── The first wall of the gallery: only this introduction. ── */
  entrance: {
    title: 'Valler',
    signature: 'assets/images/photography/brand/signature.png',   // shown in place of the title
    subtitle: 'Photographs',
    text: [
      'I am a researcher in Oxford. With a camera I look for quiet moments, people, and the play of light.',
    ],
    /* two strips of photographs drift diagonally across the introduction wall.
       Placeholders for now: swap in the ones you want (folder/file, as in the gallery below). */
    strips: {
      upper: ['highlights/831A4384.jpg', 'highlights/831A9244.jpg', 'highlights/IMG_0010.jpg',
              'highlights/IMG_2328.jpg', 'highlights/831A4439.jpg', 'highlights/IMG_5535.jpg',
              'highlights/IMG_0518.jpg', 'highlights/IMG_7100.jpg'],
      lower: ['graduation/IMG_4044.jpg', 'graduation/IMG_2581.jpg', 'graduation/IMG_4909.jpg',
              'graduation/IMG_5901.jpg', 'graduation/IMG_2345.jpg',
              'graduation/IMG_4885.jpg', 'graduation/IMG_6212.jpg'],
    },
  },

  /* ── The contact page: messages are addressed here ── */
  contact: {
    email: 'valler4044@gmail.com',
  },

  /* ── Your favourites: wall 01 of the gallery ── */
  highlights: [
    // title and place show under the photograph inside the quiet room; leave them '' to show nothing
    { photo: 'highlights/831A4384.jpg', title: '',                     place: '' },
    { photo: 'highlights/831A4439.jpg', title: '',                     place: '' },
    { photo: 'highlights/831A9244.jpg', title: 'The cloister walk',    place: 'Oxford' },
    { photo: 'highlights/IMG_0010.jpg', title: '',                     place: '' },
    { photo: 'highlights/IMG_0518.jpg', title: '',                     place: '' },
    { photo: 'highlights/IMG_2328.jpg', title: 'A bench in the quad',  place: 'Oxford' },
    { photo: 'highlights/IMG_5535.jpg', title: 'Through the gate',     place: 'Radcliffe Camera, Oxford' },
    { photo: 'highlights/IMG_7100.jpg', title: '',                     place: '' },
  ],

  /* ── The gallery: after the introduction, a row of walls, one theme per wall, in this order ──
     feature     the one large photograph hung on that wall
     series      what opens when you click it: 'highlights' (the list above),
     collection  …or a whole folder,
     opens:'book' …or the Oxford book. */
  gallery: {
    walls: [
      // Highlights is off for now; to bring it back, put this line back in (and renumber):
      // { id: 'highlights',   no: '01', title: 'Highlights',   note: 'A few favourites', feature: 'highlights/831A9244.jpg', series: 'highlights' },
      { id: 'graduation',   no: '01', title: 'Graduation',   note: 'Oxford, by season and weather',
        feature: 'graduation/IMG_7100.jpg', opens: 'book' },
      { id: 'a-normal-day', no: '02', title: 'An Ordinary Day', note: 'Portraits',
        feature: 'a-normal-day/IMG_2067.jpg', collection: 'a-normal-day' },
      { id: 'couple',       no: '03', title: 'Couples',      note: 'Two people, one afternoon',
        feature: 'couple/IMG_5535.jpg', collection: 'couple' },
      { id: 'on-the-way',   no: '04', title: 'On the Way',   note: 'Travel, water, night',
        feature: 'on-the-way/831A7525.jpg', collection: 'on-the-way' },
      { id: 'others',       no: '05', title: 'Others',       note: 'Lakes, rooftops, autumn',
        feature: 'others/831A4384.jpg', collection: 'others' },
    ],
  },

  /* Never hang these (two-photo collages, near-duplicates). */
  exclude: [
    'graduation/IMG_5478.jpg', 'graduation/IMG_5480.jpg',
    'graduation/7L6A1082.jpg',
    'a-normal-day/IMG_1129.jpg', 'a-normal-day/IMG_3413.jpg',
    'others/IMG_5592.jpg',
  ],

  /* ── The Oxford book: a set of cloth-bound volumes, by season and weather, plus the whole album.
     cloth    the colour of the binding, taken from the photographs (hoods, sandstone, wet road, gowns, oak)
     cover    the photograph set into the front board
     volumes  how the chapters are bound: chapters of fewer than ten photographs share one volume ── */
  book: {
    title: 'Oxford',
    subtitle: 'Graduation days, by season and weather',
    cloth: '#22344b',
    volumes: [
      { chapters: ['spring', 'rain', 'winter'], tab: 'Spring · Rain · Winter', name: 'Cold air',
        line: 'First bouquets, umbrellas, long shadows.', cloth: '#3f6b8c', cover: 'IMG_3988' },
      { chapters: ['summer'] },
      { chapters: ['indoors'] },
    ],
    chapters: [
      { id: 'spring', tab: 'Spring', name: 'First light', weather: 'sun',
        line: 'March. Cold air, clear stone, the first bouquets.',
        cloth: '#3f6b8c', cover: 'IMG_3988',
        photos: ['IMG_3975', 'IMG_3977', 'IMG_3973', 'IMG_3981', 'IMG_3988', 'IMG_4044',
                 'IMG_2587', 'IMG_2589', 'FFFC5649-9CC3-4D40-94AD-E3A298E45C79'] },
      { id: 'summer', tab: 'Summer', name: 'Long gold', weather: 'sun',
        line: 'June to August. Warm walls and late evenings.',
        cloth: '#b88a4b', cover: 'IMG_2581',
        photos: ['IMG_2353', 'IMG_2362', 'IMG_2328', 'IMG_2368', 'IMG_2580', 'IMG_2581', 'IMG_2585',
                 'IMG_2592', 'IMG_2808', 'IMG_2809', 'IMG_2815', 'IMG_2918', 'IMG_2919', 'IMG_3343',
                 'IMG_4867', 'IMG_4873', 'IMG_4877', 'IMG_4904', 'IMG_4905', 'IMG_4909', 'IMG_4927',
                 'IMG_4928', 'IMG_5077', 'IMG_5105', 'IMG_5519', 'IMG_5765', 'IMG_5861', 'IMG_5862',
                 'IMG_5863', 'IMG_5864', 'IMG_5886', 'IMG_5888', 'IMG_5889', 'IMG_5901', 'IMG_5908',
                 'IMG_5910', 'IMG_5913', '7L6A0984', '7L6A0988', '7L6A1081', '7L6A1194'] },
      { id: 'rain', tab: 'Rain', name: 'Wet stone', weather: 'rain',
        line: 'Umbrellas, reflections, gowns held off the ground.',
        cloth: '#4b585f', cover: 'IMG_4886',
        photos: ['IMG_4011', 'IMG_4013', 'IMG_4014', 'IMG_4015', 'IMG_4884', 'IMG_4885', 'IMG_4886'] },
      { id: 'winter', tab: 'Autumn · Winter', name: 'Short days', weather: 'snow',
        line: 'October to December. Low sun, long shadows.',
        cloth: '#7c2c2b', cover: 'IMG_6272',
        photos: ['IMG_6212', 'IMG_6262', 'IMG_6272', 'IMG_7100', 'IMG_7102',
                 'IMG_7104', 'IMG_7106', 'IMG_7107', '1F3E45B6-CBE0-453E-8576-6FA654527A8D'] },
      { id: 'indoors', tab: 'Window light', name: 'Any weather', weather: 'window',
        line: 'Halls, chapels and libraries, lit from the side.',
        cloth: '#5c3d28', cover: '831A2512',
        photos: ['831A2512', 'IMG_2326', 'IMG_2345', 'IMG_2405', 'IMG_2421', 'IMG_3344', 'IMG_3345',
                 'IMG_5099', 'IMG_5890', 'IMG_5914', 'IMG_5916', 'IMG_6261'] },
    ],
  },
};
