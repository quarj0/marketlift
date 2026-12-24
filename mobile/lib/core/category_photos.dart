// Mirrors the reviewed web category-photo registry. Keep both in sync.
const categoryPhotoSources = <String, String>{
  'admin-office': '/images/categories/admin-office.webp',
  'agriculture': '/images/categories/agriculture.webp',
  'animal-feed':
      'https://assets.marketlift.com.br/categories/photographic/v1/animal-feed.webp',
  'animals-pets':
      'https://assets.marketlift.com.br/categories/photographic/v1/animals-pets.webp',
  'apartments-for-rent': '/images/categories/apartments-for-rent.webp',
  'apartments-for-sale': '/images/categories/apartments-for-sale.webp',
  'audio':
      'https://assets.marketlift.com.br/categories/photographic/v1/audio.webp',
  'automotive-services': '/images/categories/automotive-services.webp',
  'babies-kids':
      'https://assets.marketlift.com.br/categories/photographic/v1/babies-kids.webp',
  'baby-clothing':
      'https://assets.marketlift.com.br/categories/photographic/v1/baby-clothing.webp',
  'baby-gear':
      'https://assets.marketlift.com.br/categories/photographic/v1/baby-gear.webp',
  'bags-accessories':
      'https://assets.marketlift.com.br/categories/photographic/v1/bags-accessories.webp',
  'beauty-personal-care':
      'https://assets.marketlift.com.br/categories/photographic/v1/beauty-personal-care.webp',
  'beauty-services': '/images/categories/beauty-services.webp',
  'beauty-tools': '/images/categories/beauty-tools.webp',
  'birds':
      'https://assets.marketlift.com.br/categories/photographic/v1/birds.webp',
  'books-media': '/images/categories/books-media.webp',
  'building-materials': '/images/categories/building-materials.webp',
  'buses-vans':
      'https://assets.marketlift.com.br/categories/photographic/v1/buses-vans.webp',
  'business': '/images/categories/business.webp',
  'business-industry':
      'https://assets.marketlift.com.br/categories/photographic/v1/business-industry.webp',
  'business-services': '/images/categories/business-services.webp',
  'cameras':
      'https://assets.marketlift.com.br/categories/photographic/v1/cameras.webp',
  'cars':
      'https://assets.marketlift.com.br/categories/photographic/v1/cars.webp',
  'cats': '/images/categories/cats.webp',
  'childrens-clothing':
      'https://assets.marketlift.com.br/categories/photographic/v1/childrens-clothing.webp',
  'commercial-equipments-tools':
      '/images/categories/commercial-equipments-tools.webp',
  'commercial-property':
      'https://assets.marketlift.com.br/categories/photographic/v1/commercial-property.webp',
  'computer-cables-adapters':
      '/images/categories/computer-cables-adapters.webp',
  'computer-components': '/images/categories/computer-components.webp',
  'computer-keyboards': '/images/categories/computer-keyboards.webp',
  'computer-mice': '/images/categories/computer-mice.webp',
  'computer-monitors': '/images/categories/computer-monitors.webp',
  'computer-storage': '/images/categories/computer-storage.webp',
  'computer-webcams': '/images/categories/computer-webcams.webp',
  'computers':
      'https://assets.marketlift.com.br/categories/photographic/v1/computers.webp',
  'construction-services': '/images/categories/construction-services.webp',
  'construction-tools': '/images/categories/construction-tools.webp',
  'crops-produce': '/images/categories/crops-produce.webp',
  'desktop-computers': '/images/categories/desktop-computers.webp',
  'dogs': '/images/categories/dogs.webp',
  'doors-windows':
      'https://assets.marketlift.com.br/categories/photographic/v1/doors-windows.webp',
  'education': '/images/categories/education.webp',
  'electrical-plumbing': '/images/categories/electrical-plumbing.webp',
  'electronics':
      'https://assets.marketlift.com.br/categories/photographic/v1/electronics.webp',
  'engineering': '/images/categories/engineering.webp',
  'event-services': '/images/categories/event-services.webp',
  'external-drives': '/images/categories/external-drives.webp',
  'farm-machinery':
      'https://assets.marketlift.com.br/categories/photographic/v1/farm-machinery.webp',
  'fashion':
      'https://assets.marketlift.com.br/categories/photographic/v1/fashion.webp',
  'feeding':
      'https://assets.marketlift.com.br/categories/photographic/v1/feeding.webp',
  'finance-accounting': '/images/categories/finance-accounting.webp',
  'flash-drives': '/images/categories/flash-drives.webp',
  'food-agriculture-farming':
      'https://assets.marketlift.com.br/categories/photographic/v1/food-agriculture-farming.webp',
  'food-beverages': '/images/categories/food-beverages.webp',
  'fragrances':
      'https://assets.marketlift.com.br/categories/photographic/v1/fragrances.webp',
  'furniture':
      'https://assets.marketlift.com.br/categories/photographic/v1/furniture.webp',
  'gaming':
      'https://assets.marketlift.com.br/categories/photographic/v1/gaming.webp',
  'garden-outdoor':
      'https://assets.marketlift.com.br/categories/photographic/v1/garden-outdoor.webp',
  'generators':
      'https://assets.marketlift.com.br/categories/photographic/v1/generators.webp',
  'haircare':
      'https://assets.marketlift.com.br/categories/photographic/v1/haircare.webp',
  'hand-tools':
      'https://assets.marketlift.com.br/categories/photographic/v1/hand-tools.webp',
  'hard-disk-drives': '/images/categories/hard-disk-drives.webp',
  'healthcare': '/images/categories/healthcare.webp',
  'hobbies-collectibles':
      'https://assets.marketlift.com.br/categories/photographic/v1/hobbies-collectibles.webp',
  'home': '/images/categories/home.webp',
  'home-appliances':
      'https://assets.marketlift.com.br/categories/photographic/v1/home-appliances.webp',
  'home-decor':
      'https://assets.marketlift.com.br/categories/photographic/v1/home-decor.webp',
  'home-furniture-appliances':
      'https://assets.marketlift.com.br/categories/photographic/v1/home-furniture-appliances.webp',
  'home-services': '/images/categories/home-services.webp',
  'hospitality': '/images/categories/hospitality.webp',
  'houses-for-rent': '/images/categories/houses-for-rent.webp',
  'houses-for-sale': '/images/categories/houses-for-sale.webp',
  'industrial-machinery': '/images/categories/industrial-machinery.webp',
  'it-services': '/images/categories/it-services.webp',
  'jobs':
      'https://assets.marketlift.com.br/categories/photographic/v1/jobs.webp',
  'kitchen-appliances':
      'https://assets.marketlift.com.br/categories/photographic/v1/kitchen-appliances.webp',
  'land': '/images/categories/land.webp',
  'land-plots': '/images/categories/land-plots.webp',
  'laptops': '/images/categories/laptops.webp',
  'leisure-activities':
      'https://assets.marketlift.com.br/categories/photographic/v1/leisure-activities.webp',
  'lessons-training': '/images/categories/lessons-training.webp',
  'lighting':
      'https://assets.marketlift.com.br/categories/photographic/v1/lighting.webp',
  'livestock':
      'https://assets.marketlift.com.br/categories/photographic/v1/livestock.webp',
  'livestock-poultry': '/images/categories/livestock-poultry.webp',
  'logistics-delivery': '/images/categories/logistics-delivery.webp',
  'makeup':
      'https://assets.marketlift.com.br/categories/photographic/v1/makeup.webp',
  'maternity':
      'https://assets.marketlift.com.br/categories/photographic/v1/maternity.webp',
  'measuring-tools':
      'https://assets.marketlift.com.br/categories/photographic/v1/measuring-tools.webp',
  'medical-equipment':
      'https://assets.marketlift.com.br/categories/photographic/v1/medical-equipment.webp',
  'memory-cards': '/images/categories/memory-cards.webp',
  'mens-fashion':
      'https://assets.marketlift.com.br/categories/photographic/v1/mens-fashion.webp',
  'motorcycles':
      'https://assets.marketlift.com.br/categories/photographic/v1/motorcycles.webp',
  'musical-instruments': '/images/categories/musical-instruments.webp',
  'networking':
      'https://assets.marketlift.com.br/categories/photographic/v1/networking.webp',
  'nursery':
      'https://assets.marketlift.com.br/categories/photographic/v1/nursery.webp',
  'office-equipment':
      'https://assets.marketlift.com.br/categories/photographic/v1/office-equipment.webp',
  'other': '/images/categories/other.webp',
  'other-babies-kids': '/images/categories/other-babies-kids.webp',
  'other-beauty-personal-care':
      '/images/categories/other-beauty-personal-care.webp',
  'other-business-industry': '/images/categories/other-business-industry.webp',
  'other-commercial-equipment':
      '/images/categories/other-commercial-equipment.webp',
  'other-computer-accessories':
      '/images/categories/other-computer-accessories.webp',
  'other-electronics': '/images/categories/other-electronics.webp',
  'other-fashion': '/images/categories/other-fashion.webp',
  'other-food-agriculture-farming':
      '/images/categories/other-food-agriculture-farming.webp',
  'other-home-furniture-appliances':
      '/images/categories/other-home-furniture-appliances.webp',
  'other-jobs': '/images/categories/other-jobs.webp',
  'other-leisure-activities':
      '/images/categories/other-leisure-activities.webp',
  'other-pets': '/images/categories/other-pets.webp',
  'other-phones-tablets': '/images/categories/other-phones-tablets.webp',
  'other-property': '/images/categories/other-property.webp',
  'other-repair-construction':
      '/images/categories/other-repair-construction.webp',
  'other-services': '/images/categories/other-services.webp',
  'outdoor-camping': '/images/categories/outdoor-camping.webp',
  'personal-care':
      'https://assets.marketlift.com.br/categories/photographic/v1/personal-care.webp',
  'pet-supplies':
      'https://assets.marketlift.com.br/categories/photographic/v1/pet-supplies.webp',
  'phone-accessories':
      'https://assets.marketlift.com.br/categories/photographic/v1/phone-accessories.webp',
  'phones':
      'https://assets.marketlift.com.br/categories/photographic/v1/phones.webp',
  'phones-tablets':
      'https://assets.marketlift.com.br/categories/photographic/v1/phones-tablets.webp',
  'power-tools':
      'https://assets.marketlift.com.br/categories/photographic/v1/power-tools.webp',
  'printers-scanners':
      'https://assets.marketlift.com.br/categories/photographic/v1/printers-scanners.webp',
  'printing-equipment':
      'https://assets.marketlift.com.br/categories/photographic/v1/printing-equipment.webp',
  'properties': '/images/categories/properties.webp',
  'property':
      'https://assets.marketlift.com.br/categories/photographic/v1/property.webp',
  'repair-construction':
      'https://assets.marketlift.com.br/categories/photographic/v1/repair-construction.webp',
  'restaurant-equipment':
      'https://assets.marketlift.com.br/categories/photographic/v1/restaurant-equipment.webp',
  'roofing':
      'https://assets.marketlift.com.br/categories/photographic/v1/roofing.webp',
  'rooms-shared':
      'https://assets.marketlift.com.br/categories/photographic/v1/rooms-shared.webp',
  'safety-equipment':
      'https://assets.marketlift.com.br/categories/photographic/v1/safety-equipment.webp',
  'sales-marketing': '/images/categories/sales-marketing.webp',
  'seeds-fertilizer': '/images/categories/seeds-fertilizer.webp',
  'services':
      'https://assets.marketlift.com.br/categories/photographic/v1/services.webp',
  'shoes':
      'https://assets.marketlift.com.br/categories/photographic/v1/shoes.webp',
  'short-lets': '/images/categories/short-lets.webp',
  'skincare':
      'https://assets.marketlift.com.br/categories/photographic/v1/skincare.webp',
  'smart-watches':
      'https://assets.marketlift.com.br/categories/photographic/v1/smart-watches.webp',
  'software-it': '/images/categories/software-it.webp',
  'solid-state-drives': '/images/categories/solid-state-drives.webp',
  'sports-fitness': '/images/categories/sports-fitness.webp',
  'tablets':
      'https://assets.marketlift.com.br/categories/photographic/v1/tablets.webp',
  'tickets-events': '/images/categories/tickets-events.webp',
  'toys-games': '/images/categories/toys-games.webp',
  'trades-labor': '/images/categories/trades-labor.webp',
  'trucks-commercial-vehicles':
      'https://assets.marketlift.com.br/categories/photographic/v1/trucks-commercial-vehicles.webp',
  'tvs-video':
      'https://assets.marketlift.com.br/categories/photographic/v1/tvs-video.webp',
  'vehicle-accessories': '/images/categories/vehicle-accessories.webp',
  'vehicle-parts':
      'https://assets.marketlift.com.br/categories/photographic/v1/vehicle-parts.webp',
  'vehicles':
      'https://assets.marketlift.com.br/categories/photographic/v1/vehicles.webp',
  'watches-jewelry':
      'https://assets.marketlift.com.br/categories/photographic/v1/watches-jewelry.webp',
  'womens-fashion':
      'https://assets.marketlift.com.br/categories/photographic/v1/womens-fashion.webp',
};

String? categoryPhotoUrl(String id) {
  final source = categoryPhotoSources[id];
  if (source == null) return null;
  return source.startsWith('/') ? 'https://marketlift.com.br$source' : source;
}
