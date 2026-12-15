/* Düz veri: hem 2B portreler hem 3B figürler aynı kişiyi çizsin diye tek kaynak. */
export const SHEET = {
  hasan: { ad: 'Hasan', rol: 'anestezi teknikeri', skin: '#b98560', cheek: '#c27a5a', brow: '#2a1d14', iris: '#4a2c16', hair: '#1f1812',
    cap: { type: 'cloth', color: '#21455c', color2: '#8fb7c9', pattern: 'dots' }, mask: '#cfe6ea', top: '#2c8ea4', stache: true, browThick: 1.15, kind: true, w: 1.08, age: 0.4, badge: '#e9eceb' },
  mustafa: { ad: 'Mustafa Bey', rol: 'genel cerrahi', skin: '#c49a78', cheek: '#c98a6c', brow: '#4d4943', iris: '#2c2118', hair: '#aaa7a0',
    cap: { type: 'cloth', color: '#3d6b4a', color2: '#a9cbb0', pattern: 'stripes' }, mask: '#bcd9c3', top: '#2b7a6e', glasses: true, browThick: 1.7, w: 1.04, age: 0.85, older: true, badge: '#e9eceb' },
  asistan: { ad: 'Dr. Kerem', rol: 'asistan cerrah', skin: '#b4805f', cheek: '#bf7456', brow: '#2b1d15', iris: '#3a2616', hair: '#1c1612',
    cap: { type: 'bouffant', color: '#7fb4c6', color2: '#7fb4c6' }, mask: '#c9e8ee', top: '#338a7b', browThick: 0.9, w: 0.98, age: 0.15, badge: '#e9eceb' },
  scrub: { ad: 'Fatma Hemşire', rol: 'ameliyat hemşiresi', skin: '#d3a182', cheek: '#d98f78', brow: '#3a2a20', iris: '#3b2a1c', hair: '#4a3a2e',
    cap: { type: 'cloth', color: '#7a4f9a', color2: '#e3c7ee', pattern: 'flowers' }, mask: '#d2eef0', top: '#2a7a84', female: true, browThick: 0.8, w: 0.92, age: 0.55, badge: '#e9eceb' },
  sevgi: { ad: 'Sevgi Hemşire', rol: 'sirküle hemşire', skin: '#d6a47f', cheek: '#e0907a', brow: '#2a1c14', iris: '#2a1c14', hair: '#2a1c14',
    cap: { type: 'cloth', color: '#c2577a', color2: '#f7dbe5', pattern: 'dots' }, mask: '#bcd9c3', top: '#3d6b4a', female: true, browThick: 0.85, w: 0.92, age: 0.35, badge: '#f4f4ef' },
  elif: { ad: 'Dr. Elif', rol: 'asistan', skin: '#e0b592', cheek: '#e89f8a', brow: '#3b2418', iris: '#5d4a22', hair: '#3b2418',
    cap: { type: 'cloth', color: '#7b6fb0', color2: '#f0e6a8', pattern: 'moons' }, mask: '#cfe6ea', top: '#2f7f86', female: true, ponytail: true, browThick: 0.8, w: 0.9, age: 0.1, badge: '#f4f4ef' },
  gulay: { ad: 'Gülay Hanım', rol: 'kan merkezi', skin: '#dcae8a', cheek: '#e59a84', brow: '#4a2f22', iris: '#3a2a1c', hair: '#5a3524', cap: null, mask: null, top: '#f1f1ee', female: true, headset: true },
  hasta: { ad: 'Hasta', rol: '', skin: '#d8a888', cheek: '#d98f78', brow: '#2a2019', iris: '#2a2019', hair: '#3a2e26', cap: { type: 'bouffant', color: '#8cc7b6', color2: '#8cc7b6' }, mask: null, top: '#9cc7cf', pale: true, age: 0.6 },
  anlatici: { ad: '', rol: '', none: true }
};
