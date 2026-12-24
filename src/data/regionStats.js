// Ölçeğe Göre Bölge & İlçe Dükkan İstatistik Çapaları
// Harita çok uzaklaştırıldığında (tüm İstanbul / Türkiye ölçeği) ekranı boş bırakmadan
// yuvarlatılmış bölge balonları (ör. "130k+", "18k+") gösterir; yaklaştıkça gerçek yüklü dükkanlara geçer.

export const MACRO_REGIONS = [
  { name: 'İstanbul', lat: 41.015, lon: 29.01, baseCount: 132000 },
  { name: 'Ankara', lat: 39.925, lon: 32.855, baseCount: 64000 },
  { name: 'İzmir', lat: 38.423, lon: 27.142, baseCount: 52000 },
  { name: 'Bursa', lat: 40.195, lon: 29.06, baseCount: 31000 },
  { name: 'Antalya', lat: 36.896, lon: 30.713, baseCount: 34000 },
  { name: 'Kocaeli', lat: 40.768, lon: 29.935, baseCount: 22000 },
  { name: 'Adana', lat: 37.0, lon: 35.321, baseCount: 21000 },
  { name: 'Konya', lat: 37.871, lon: 32.484, baseCount: 19000 },
  { name: 'Gaziantep', lat: 37.066, lon: 37.383, baseCount: 18000 },
  { name: 'Mersin', lat: 36.812, lon: 34.641, baseCount: 16000 },
  { name: 'Samsun', lat: 41.286, lon: 36.33, baseCount: 14000 },
  { name: 'Eskişehir', lat: 39.776, lon: 30.52, baseCount: 13000 },
  { name: 'Kayseri', lat: 38.731, lon: 35.478, baseCount: 14000 },
  { name: 'Diyarbakır', lat: 37.914, lon: 40.23, baseCount: 13000 },
  { name: 'Trabzon', lat: 41.001, lon: 39.717, baseCount: 11000 },
  { name: 'Tekirdağ', lat: 40.983, lon: 27.516, baseCount: 11000 },
  { name: 'Muğla', lat: 37.215, lon: 28.363, baseCount: 12000 },
  { name: 'Sakarya', lat: 40.756, lon: 30.378, baseCount: 11000 },
  { name: 'London', lat: 51.507, lon: -0.127, baseCount: 145000 },
  { name: 'Berlin', lat: 52.52, lon: 13.405, baseCount: 78000 },
  { name: 'Paris', lat: 48.856, lon: 2.352, baseCount: 95000 },
  { name: 'New York', lat: 40.712, lon: -74.006, baseCount: 160000 },
];

export const METRO_ZONES = [
  // İstanbul Anadolu & Kocaeli Batı
  { name: 'Kadıköy', lat: 40.982, lon: 29.037, baseCount: 12400 },
  { name: 'Üsküdar', lat: 41.024, lon: 29.018, baseCount: 8900 },
  { name: 'Ataşehir', lat: 40.985, lon: 29.115, baseCount: 7400 },
  { name: 'Ümraniye', lat: 41.022, lon: 29.11, baseCount: 9200 },
  { name: 'Maltepe', lat: 40.935, lon: 29.133, baseCount: 6800 },
  { name: 'Kartal', lat: 40.892, lon: 29.19, baseCount: 6200 },
  { name: 'Pendik', lat: 40.879, lon: 29.245, baseCount: 8400 },
  { name: 'Tuzla', lat: 40.822, lon: 29.305, baseCount: 4200 },
  { name: 'Beykoz', lat: 41.125, lon: 29.1, baseCount: 3800 },
  { name: 'Gebze', lat: 40.802, lon: 29.431, baseCount: 6100 },
  { name: 'Darıca', lat: 40.774, lon: 29.375, baseCount: 2800 },
  { name: 'Çayırova', lat: 40.824, lon: 29.373, baseCount: 2400 },
  { name: 'İzmit', lat: 40.766, lon: 29.917, baseCount: 7500 },
  // İstanbul Avrupa
  { name: 'Beşiktaş', lat: 41.043, lon: 29.007, baseCount: 11200 },
  { name: 'Şişli', lat: 41.061, lon: 28.987, baseCount: 13800 },
  { name: 'Beyoğlu', lat: 41.036, lon: 28.977, baseCount: 12100 },
  { name: 'Fatih', lat: 41.016, lon: 28.949, baseCount: 15600 },
  { name: 'Bakırköy', lat: 40.98, lon: 28.872, baseCount: 9400 },
  { name: 'Sarıyer', lat: 41.11, lon: 29.05, baseCount: 5900 },
  { name: 'Başakşehir', lat: 41.094, lon: 28.802, baseCount: 6400 },
  { name: 'Beylikdüzü', lat: 41.001, lon: 28.641, baseCount: 7100 },
];
