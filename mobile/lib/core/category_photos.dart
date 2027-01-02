import 'package:flutter/widgets.dart';

import 'marketlift_media.dart';

/// Web artwork used for each category tile, mirrored from the web app's
/// `category-photos.json` so the app shows the same photos as the site.
/// Unknown categories return null and fall back to an icon.
class CategoryPhoto {
  const CategoryPhoto(
    this.path, {
    required this.background,
    required this.cover,
  });

  /// Absolute asset URL, or a path served from the public web origin.
  final String path;
  final Color background;

  /// Local catalog artwork fills its tile; remote transparent artwork is
  /// contained with breathing room, matching the website.
  final bool cover;

  String get url => path.startsWith('/') ? resolveMarketliftWebAsset(path) : path;
}

const _photos = <String, CategoryPhoto>{
  'admin-office': CategoryPhoto(
    '/images/categories/admin-office.webp',
    background: Color(0xFFEFF6FF),
    cover: true,
  ),
  'agriculture': CategoryPhoto(
    '/images/categories/agriculture.webp',
    background: Color(0xFFF8FAFC),
    cover: true,
  ),
  'animal-feed': CategoryPhoto(
    'https://assets.marketlift.com.br/categories/photographic/v1/animal-feed.webp',
    background: Color(0xFFF0FDF4),
    cover: false,
  ),
  'animals-pets': CategoryPhoto(
    'https://assets.marketlift.com.br/categories/photographic/v1/animals-pets.webp',
    background: Color(0xFFF0FDFA),
    cover: false,
  ),
  'apartments-for-rent': CategoryPhoto(
    '/images/categories/apartments-for-rent.webp',
    background: Color(0xFFECFDF5),
    cover: true,
  ),
  'apartments-for-sale': CategoryPhoto(
    '/images/categories/apartments-for-sale.webp',
    background: Color(0xFFECFDF5),
    cover: true,
  ),
  'audio': CategoryPhoto(
    'https://assets.marketlift.com.br/categories/photographic/v1/audio.webp',
    background: Color(0xFFFAF5FF),
    cover: false,
  ),
  'automotive-services': CategoryPhoto(
    '/images/categories/automotive-services.webp',
    background: Color(0xFFF0F9FF),
    cover: true,
  ),
  'babies-kids': CategoryPhoto(
    'https://assets.marketlift.com.br/categories/photographic/v1/babies-kids.webp',
    background: Color(0xFFF0F9FF),
    cover: false,
  ),
  'baby-clothing': CategoryPhoto(
    'https://assets.marketlift.com.br/categories/photographic/v1/baby-clothing.webp',
    background: Color(0xFFF0F9FF),
    cover: false,
  ),
  'baby-gear': CategoryPhoto(
    'https://assets.marketlift.com.br/categories/photographic/v1/baby-gear.webp',
    background: Color(0xFFF0F9FF),
    cover: false,
  ),
  'bags-accessories': CategoryPhoto(
    'https://assets.marketlift.com.br/categories/photographic/v1/bags-accessories.webp',
    background: Color(0xFFFDF2F8),
    cover: false,
  ),
  'beauty-personal-care': CategoryPhoto(
    'https://assets.marketlift.com.br/categories/photographic/v1/beauty-personal-care.webp',
    background: Color(0xFFFFF1F2),
    cover: false,
  ),
  'beauty-services': CategoryPhoto(
    '/images/categories/beauty-services.webp',
    background: Color(0xFFF0F9FF),
    cover: true,
  ),
  'beauty-tools': CategoryPhoto(
    '/images/categories/beauty-tools.webp',
    background: Color(0xFFFFF1F2),
    cover: true,
  ),
  'birds': CategoryPhoto(
    'https://assets.marketlift.com.br/categories/photographic/v1/birds.webp',
    background: Color(0xFFF0FDFA),
    cover: false,
  ),
  'books-media': CategoryPhoto(
    '/images/categories/books-media.webp',
    background: Color(0xFFF5F3FF),
    cover: true,
  ),
  'building-materials': CategoryPhoto(
    '/images/categories/building-materials.webp',
    background: Color(0xFFFEFCE8),
    cover: true,
  ),
  'buses-vans': CategoryPhoto(
    'https://assets.marketlift.com.br/categories/photographic/v1/buses-vans.webp',
    background: Color(0xFFFFF7ED),
    cover: false,
  ),
  'business': CategoryPhoto(
    '/images/categories/business.webp',
    background: Color(0xFFF0F9FF),
    cover: true,
  ),
  'business-industry': CategoryPhoto(
    'https://assets.marketlift.com.br/categories/photographic/v1/business-industry.webp',
    background: Color(0xFFF1F5F9),
    cover: false,
  ),
  'business-services': CategoryPhoto(
    '/images/categories/business-services.webp',
    background: Color(0xFFF0F9FF),
    cover: true,
  ),
  'cameras': CategoryPhoto(
    'https://assets.marketlift.com.br/categories/photographic/v1/cameras.webp',
    background: Color(0xFFFDF4FF),
    cover: false,
  ),
  'cars': CategoryPhoto(
    'https://assets.marketlift.com.br/categories/photographic/v1/cars.webp',
    background: Color(0xFFFFF7ED),
    cover: false,
  ),
  'cats': CategoryPhoto(
    '/images/categories/cats.webp',
    background: Color(0xFFF0FDFA),
    cover: true,
  ),
  'childrens-clothing': CategoryPhoto(
    'https://assets.marketlift.com.br/categories/photographic/v1/childrens-clothing.webp',
    background: Color(0xFFFDF2F8),
    cover: false,
  ),
  'commercial-equipments-tools': CategoryPhoto(
    '/images/categories/commercial-equipments-tools.webp',
    background: Color(0xFFF1F5F9),
    cover: true,
  ),
  'commercial-property': CategoryPhoto(
    'https://assets.marketlift.com.br/categories/photographic/v1/commercial-property.webp',
    background: Color(0xFFECFDF5),
    cover: false,
  ),
  'computer-cables-adapters': CategoryPhoto(
    '/images/categories/computer-cables-adapters.webp',
    background: Color(0xFFF8FAFC),
    cover: true,
  ),
  'computer-components': CategoryPhoto(
    '/images/categories/computer-components.webp',
    background: Color(0xFFF8FAFC),
    cover: true,
  ),
  'computer-keyboards': CategoryPhoto(
    '/images/categories/computer-keyboards.webp',
    background: Color(0xFFF8FAFC),
    cover: true,
  ),
  'computer-mice': CategoryPhoto(
    '/images/categories/computer-mice.webp',
    background: Color(0xFFF8FAFC),
    cover: true,
  ),
  'computer-monitors': CategoryPhoto(
    '/images/categories/computer-monitors.webp',
    background: Color(0xFFF8FAFC),
    cover: true,
  ),
  'computer-storage': CategoryPhoto(
    '/images/categories/computer-storage.webp',
    background: Color(0xFFF8FAFC),
    cover: true,
  ),
  'computer-webcams': CategoryPhoto(
    '/images/categories/computer-webcams.webp',
    background: Color(0xFFF8FAFC),
    cover: true,
  ),
  'computers': CategoryPhoto(
    'https://assets.marketlift.com.br/categories/photographic/v1/computers.webp',
    background: Color(0xFFEFF6FF),
    cover: false,
  ),
  'construction-services': CategoryPhoto(
    '/images/categories/construction-services.webp',
    background: Color(0xFFFEFCE8),
    cover: true,
  ),
  'construction-tools': CategoryPhoto(
    '/images/categories/construction-tools.webp',
    background: Color(0xFFFEFCE8),
    cover: true,
  ),
  'crops-produce': CategoryPhoto(
    '/images/categories/crops-produce.webp',
    background: Color(0xFFF0FDF4),
    cover: true,
  ),
  'desktop-computers': CategoryPhoto(
    '/images/categories/desktop-computers.webp',
    background: Color(0xFFF8FAFC),
    cover: true,
  ),
  'dogs': CategoryPhoto(
    '/images/categories/dogs.webp',
    background: Color(0xFFF0FDFA),
    cover: true,
  ),
  'doors-windows': CategoryPhoto(
    'https://assets.marketlift.com.br/categories/photographic/v1/doors-windows.webp',
    background: Color(0xFFFEFCE8),
    cover: false,
  ),
  'education': CategoryPhoto(
    '/images/categories/education.webp',
    background: Color(0xFFEFF6FF),
    cover: true,
  ),
  'electrical-plumbing': CategoryPhoto(
    '/images/categories/electrical-plumbing.webp',
    background: Color(0xFFFEFCE8),
    cover: true,
  ),
  'electronics': CategoryPhoto(
    'https://assets.marketlift.com.br/categories/photographic/v1/electronics.webp',
    background: Color(0xFFEFF6FF),
    cover: false,
  ),
  'engineering': CategoryPhoto(
    '/images/categories/engineering.webp',
    background: Color(0xFFEFF6FF),
    cover: true,
  ),
  'event-services': CategoryPhoto(
    '/images/categories/event-services.webp',
    background: Color(0xFFF0F9FF),
    cover: true,
  ),
  'external-drives': CategoryPhoto(
    '/images/categories/external-drives.webp',
    background: Color(0xFFF8FAFC),
    cover: true,
  ),
  'farm-machinery': CategoryPhoto(
    'https://assets.marketlift.com.br/categories/photographic/v1/farm-machinery.webp',
    background: Color(0xFFF0FDF4),
    cover: false,
  ),
  'fashion': CategoryPhoto(
    'https://assets.marketlift.com.br/categories/photographic/v1/fashion.webp',
    background: Color(0xFFFDF2F8),
    cover: false,
  ),
  'feeding': CategoryPhoto(
    'https://assets.marketlift.com.br/categories/photographic/v1/feeding.webp',
    background: Color(0xFFF0F9FF),
    cover: false,
  ),
  'finance-accounting': CategoryPhoto(
    '/images/categories/finance-accounting.webp',
    background: Color(0xFFEFF6FF),
    cover: true,
  ),
  'flash-drives': CategoryPhoto(
    '/images/categories/flash-drives.webp',
    background: Color(0xFFF8FAFC),
    cover: true,
  ),
  'food-agriculture-farming': CategoryPhoto(
    'https://assets.marketlift.com.br/categories/photographic/v1/food-agriculture-farming.webp',
    background: Color(0xFFF0FDF4),
    cover: false,
  ),
  'food-beverages': CategoryPhoto(
    '/images/categories/food-beverages.webp',
    background: Color(0xFFF0FDF4),
    cover: true,
  ),
  'fragrances': CategoryPhoto(
    'https://assets.marketlift.com.br/categories/photographic/v1/fragrances.webp',
    background: Color(0xFFFFF1F2),
    cover: false,
  ),
  'furniture': CategoryPhoto(
    'https://assets.marketlift.com.br/categories/photographic/v1/furniture.webp',
    background: Color(0xFFFFFBEB),
    cover: false,
  ),
  'gaming': CategoryPhoto(
    'https://assets.marketlift.com.br/categories/photographic/v1/gaming.webp',
    background: Color(0xFFF5F3FF),
    cover: false,
  ),
  'garden-outdoor': CategoryPhoto(
    'https://assets.marketlift.com.br/categories/photographic/v1/garden-outdoor.webp',
    background: Color(0xFFF0FDF4),
    cover: false,
  ),
  'generators': CategoryPhoto(
    'https://assets.marketlift.com.br/categories/photographic/v1/generators.webp',
    background: Color(0xFFF1F5F9),
    cover: false,
  ),
  'haircare': CategoryPhoto(
    'https://assets.marketlift.com.br/categories/photographic/v1/haircare.webp',
    background: Color(0xFFFFF1F2),
    cover: false,
  ),
  'hand-tools': CategoryPhoto(
    'https://assets.marketlift.com.br/categories/photographic/v1/hand-tools.webp',
    background: Color(0xFFF1F5F9),
    cover: false,
  ),
  'hard-disk-drives': CategoryPhoto(
    '/images/categories/hard-disk-drives.webp',
    background: Color(0xFFF8FAFC),
    cover: true,
  ),
  'healthcare': CategoryPhoto(
    '/images/categories/healthcare.webp',
    background: Color(0xFFEFF6FF),
    cover: true,
  ),
  'hobbies-collectibles': CategoryPhoto(
    'https://assets.marketlift.com.br/categories/photographic/v1/hobbies-collectibles.webp',
    background: Color(0xFFF5F3FF),
    cover: false,
  ),
  'home': CategoryPhoto(
    '/images/categories/home.webp',
    background: Color(0xFFFFFBEB),
    cover: true,
  ),
  'home-appliances': CategoryPhoto(
    'https://assets.marketlift.com.br/categories/photographic/v1/home-appliances.webp',
    background: Color(0xFFFFFBEB),
    cover: false,
  ),
  'home-decor': CategoryPhoto(
    'https://assets.marketlift.com.br/categories/photographic/v1/home-decor.webp',
    background: Color(0xFFFFFBEB),
    cover: false,
  ),
  'home-furniture-appliances': CategoryPhoto(
    'https://assets.marketlift.com.br/categories/photographic/v1/home-furniture-appliances.webp',
    background: Color(0xFFFFFBEB),
    cover: false,
  ),
  'home-services': CategoryPhoto(
    '/images/categories/home-services.webp',
    background: Color(0xFFF0F9FF),
    cover: true,
  ),
  'hospitality': CategoryPhoto(
    '/images/categories/hospitality.webp',
    background: Color(0xFFEFF6FF),
    cover: true,
  ),
  'houses-for-rent': CategoryPhoto(
    '/images/categories/houses-for-rent.webp',
    background: Color(0xFFECFDF5),
    cover: true,
  ),
  'houses-for-sale': CategoryPhoto(
    '/images/categories/houses-for-sale.webp',
    background: Color(0xFFECFDF5),
    cover: true,
  ),
  'industrial-machinery': CategoryPhoto(
    '/images/categories/industrial-machinery.webp',
    background: Color(0xFFF1F5F9),
    cover: true,
  ),
  'it-services': CategoryPhoto(
    '/images/categories/it-services.webp',
    background: Color(0xFFF0F9FF),
    cover: true,
  ),
  'jobs': CategoryPhoto(
    'https://assets.marketlift.com.br/categories/photographic/v1/jobs.webp',
    background: Color(0xFFEFF6FF),
    cover: false,
  ),
  'kitchen-appliances': CategoryPhoto(
    'https://assets.marketlift.com.br/categories/photographic/v1/kitchen-appliances.webp',
    background: Color(0xFFFFFBEB),
    cover: false,
  ),
  'land': CategoryPhoto(
    '/images/categories/land.webp',
    background: Color(0xFFF8FAFC),
    cover: true,
  ),
  'land-plots': CategoryPhoto(
    '/images/categories/land-plots.webp',
    background: Color(0xFFF7FEE7),
    cover: true,
  ),
  'laptops': CategoryPhoto(
    '/images/categories/laptops.webp',
    background: Color(0xFFF8FAFC),
    cover: true,
  ),
  'leisure-activities': CategoryPhoto(
    'https://assets.marketlift.com.br/categories/photographic/v1/leisure-activities.webp',
    background: Color(0xFFF5F3FF),
    cover: false,
  ),
  'lessons-training': CategoryPhoto(
    '/images/categories/lessons-training.webp',
    background: Color(0xFFF0F9FF),
    cover: true,
  ),
  'lighting': CategoryPhoto(
    'https://assets.marketlift.com.br/categories/photographic/v1/lighting.webp',
    background: Color(0xFFFFFBEB),
    cover: false,
  ),
  'livestock': CategoryPhoto(
    'https://assets.marketlift.com.br/categories/photographic/v1/livestock.webp',
    background: Color(0xFFF0FDFA),
    cover: false,
  ),
  'livestock-poultry': CategoryPhoto(
    '/images/categories/livestock-poultry.webp',
    background: Color(0xFFF0FDF4),
    cover: true,
  ),
  'logistics-delivery': CategoryPhoto(
    '/images/categories/logistics-delivery.webp',
    background: Color(0xFFF0F9FF),
    cover: true,
  ),
  'makeup': CategoryPhoto(
    'https://assets.marketlift.com.br/categories/photographic/v1/makeup.webp',
    background: Color(0xFFFFF1F2),
    cover: false,
  ),
  'maternity': CategoryPhoto(
    'https://assets.marketlift.com.br/categories/photographic/v1/maternity.webp',
    background: Color(0xFFF0F9FF),
    cover: false,
  ),
  'measuring-tools': CategoryPhoto(
    'https://assets.marketlift.com.br/categories/photographic/v1/measuring-tools.webp',
    background: Color(0xFFF1F5F9),
    cover: false,
  ),
  'medical-equipment': CategoryPhoto(
    'https://assets.marketlift.com.br/categories/photographic/v1/medical-equipment.webp',
    background: Color(0xFFF1F5F9),
    cover: false,
  ),
  'memory-cards': CategoryPhoto(
    '/images/categories/memory-cards.webp',
    background: Color(0xFFF8FAFC),
    cover: true,
  ),
  'mens-fashion': CategoryPhoto(
    'https://assets.marketlift.com.br/categories/photographic/v1/mens-fashion.webp',
    background: Color(0xFFFDF2F8),
    cover: false,
  ),
  'motorcycles': CategoryPhoto(
    'https://assets.marketlift.com.br/categories/photographic/v1/motorcycles.webp',
    background: Color(0xFFFFF7ED),
    cover: false,
  ),
  'musical-instruments': CategoryPhoto(
    '/images/categories/musical-instruments.webp',
    background: Color(0xFFF5F3FF),
    cover: true,
  ),
  'networking': CategoryPhoto(
    'https://assets.marketlift.com.br/categories/photographic/v1/networking.webp',
    background: Color(0xFFF0F9FF),
    cover: false,
  ),
  'nursery': CategoryPhoto(
    'https://assets.marketlift.com.br/categories/photographic/v1/nursery.webp',
    background: Color(0xFFF0F9FF),
    cover: false,
  ),
  'office-equipment': CategoryPhoto(
    'https://assets.marketlift.com.br/categories/photographic/v1/office-equipment.webp',
    background: Color(0xFFF1F5F9),
    cover: false,
  ),
  'other': CategoryPhoto(
    '/images/categories/other.webp',
    background: Color(0xFFF8FAFC),
    cover: true,
  ),
  'other-babies-kids': CategoryPhoto(
    '/images/categories/other-babies-kids.webp',
    background: Color(0xFFF0F9FF),
    cover: true,
  ),
  'other-beauty-personal-care': CategoryPhoto(
    '/images/categories/other-beauty-personal-care.webp',
    background: Color(0xFFFFF1F2),
    cover: true,
  ),
  'other-business-industry': CategoryPhoto(
    '/images/categories/other-business-industry.webp',
    background: Color(0xFFF1F5F9),
    cover: true,
  ),
  'other-commercial-equipment': CategoryPhoto(
    '/images/categories/other-commercial-equipment.webp',
    background: Color(0xFFF1F5F9),
    cover: true,
  ),
  'other-computer-accessories': CategoryPhoto(
    '/images/categories/other-computer-accessories.webp',
    background: Color(0xFFF8FAFC),
    cover: true,
  ),
  'other-electronics': CategoryPhoto(
    '/images/categories/other-electronics.webp',
    background: Color(0xFFEFF6FF),
    cover: true,
  ),
  'other-fashion': CategoryPhoto(
    '/images/categories/other-fashion.webp',
    background: Color(0xFFFDF2F8),
    cover: true,
  ),
  'other-food-agriculture-farming': CategoryPhoto(
    '/images/categories/other-food-agriculture-farming.webp',
    background: Color(0xFFF0FDF4),
    cover: true,
  ),
  'other-home-furniture-appliances': CategoryPhoto(
    '/images/categories/other-home-furniture-appliances.webp',
    background: Color(0xFFFFFBEB),
    cover: true,
  ),
  'other-jobs': CategoryPhoto(
    '/images/categories/other-jobs.webp',
    background: Color(0xFFEFF6FF),
    cover: true,
  ),
  'other-leisure-activities': CategoryPhoto(
    '/images/categories/other-leisure-activities.webp',
    background: Color(0xFFF5F3FF),
    cover: true,
  ),
  'other-pets': CategoryPhoto(
    '/images/categories/other-pets.webp',
    background: Color(0xFFF0FDFA),
    cover: true,
  ),
  'other-phones-tablets': CategoryPhoto(
    '/images/categories/other-phones-tablets.webp',
    background: Color(0xFFECFEFF),
    cover: true,
  ),
  'other-property': CategoryPhoto(
    '/images/categories/other-property.webp',
    background: Color(0xFFECFDF5),
    cover: true,
  ),
  'other-repair-construction': CategoryPhoto(
    '/images/categories/other-repair-construction.webp',
    background: Color(0xFFFEFCE8),
    cover: true,
  ),
  'other-services': CategoryPhoto(
    '/images/categories/other-services.webp',
    background: Color(0xFFF0F9FF),
    cover: true,
  ),
  'outdoor-camping': CategoryPhoto(
    '/images/categories/outdoor-camping.webp',
    background: Color(0xFFF5F3FF),
    cover: true,
  ),
  'personal-care': CategoryPhoto(
    'https://assets.marketlift.com.br/categories/photographic/v1/personal-care.webp',
    background: Color(0xFFFFF1F2),
    cover: false,
  ),
  'pet-supplies': CategoryPhoto(
    'https://assets.marketlift.com.br/categories/photographic/v1/pet-supplies.webp',
    background: Color(0xFFF0FDFA),
    cover: false,
  ),
  'phone-accessories': CategoryPhoto(
    'https://assets.marketlift.com.br/categories/photographic/v1/phone-accessories.webp',
    background: Color(0xFFECFEFF),
    cover: false,
  ),
  'phones': CategoryPhoto(
    'https://assets.marketlift.com.br/categories/photographic/v1/phones.webp',
    background: Color(0xFFECFEFF),
    cover: false,
  ),
  'phones-tablets': CategoryPhoto(
    'https://assets.marketlift.com.br/categories/photographic/v1/phones-tablets.webp',
    background: Color(0xFFECFEFF),
    cover: false,
  ),
  'power-tools': CategoryPhoto(
    'https://assets.marketlift.com.br/categories/photographic/v1/power-tools.webp',
    background: Color(0xFFF1F5F9),
    cover: false,
  ),
  'printers-scanners': CategoryPhoto(
    'https://assets.marketlift.com.br/categories/photographic/v1/printers-scanners.webp',
    background: Color(0xFFF1F5F9),
    cover: false,
  ),
  'printing-equipment': CategoryPhoto(
    'https://assets.marketlift.com.br/categories/photographic/v1/printing-equipment.webp',
    background: Color(0xFFF1F5F9),
    cover: false,
  ),
  'properties': CategoryPhoto(
    '/images/categories/properties.webp',
    background: Color(0xFFF8FAFC),
    cover: true,
  ),
  'property': CategoryPhoto(
    'https://assets.marketlift.com.br/categories/photographic/v1/property.webp',
    background: Color(0xFFECFDF5),
    cover: false,
  ),
  'repair-construction': CategoryPhoto(
    'https://assets.marketlift.com.br/categories/photographic/v1/repair-construction.webp',
    background: Color(0xFFFEFCE8),
    cover: false,
  ),
  'restaurant-equipment': CategoryPhoto(
    'https://assets.marketlift.com.br/categories/photographic/v1/restaurant-equipment.webp',
    background: Color(0xFFF1F5F9),
    cover: false,
  ),
  'roofing': CategoryPhoto(
    'https://assets.marketlift.com.br/categories/photographic/v1/roofing.webp',
    background: Color(0xFFFEFCE8),
    cover: false,
  ),
  'rooms-shared': CategoryPhoto(
    'https://assets.marketlift.com.br/categories/photographic/v1/rooms-shared.webp',
    background: Color(0xFFECFDF5),
    cover: false,
  ),
  'safety-equipment': CategoryPhoto(
    'https://assets.marketlift.com.br/categories/photographic/v1/safety-equipment.webp',
    background: Color(0xFFF1F5F9),
    cover: false,
  ),
  'sales-marketing': CategoryPhoto(
    '/images/categories/sales-marketing.webp',
    background: Color(0xFFEFF6FF),
    cover: true,
  ),
  'seeds-fertilizer': CategoryPhoto(
    '/images/categories/seeds-fertilizer.webp',
    background: Color(0xFFF0FDF4),
    cover: true,
  ),
  'services': CategoryPhoto(
    'https://assets.marketlift.com.br/categories/photographic/v1/services.webp',
    background: Color(0xFFF0F9FF),
    cover: false,
  ),
  'shoes': CategoryPhoto(
    'https://assets.marketlift.com.br/categories/photographic/v1/shoes.webp',
    background: Color(0xFFFDF2F8),
    cover: false,
  ),
  'short-lets': CategoryPhoto(
    '/images/categories/short-lets.webp',
    background: Color(0xFFECFDF5),
    cover: true,
  ),
  'skincare': CategoryPhoto(
    'https://assets.marketlift.com.br/categories/photographic/v1/skincare.webp',
    background: Color(0xFFFFF1F2),
    cover: false,
  ),
  'smart-watches': CategoryPhoto(
    'https://assets.marketlift.com.br/categories/photographic/v1/smart-watches.webp',
    background: Color(0xFFECFEFF),
    cover: false,
  ),
  'software-it': CategoryPhoto(
    '/images/categories/software-it.webp',
    background: Color(0xFFEFF6FF),
    cover: true,
  ),
  'solid-state-drives': CategoryPhoto(
    '/images/categories/solid-state-drives.webp',
    background: Color(0xFFF8FAFC),
    cover: true,
  ),
  'sports-fitness': CategoryPhoto(
    '/images/categories/sports-fitness.webp',
    background: Color(0xFFF5F3FF),
    cover: true,
  ),
  'tablets': CategoryPhoto(
    'https://assets.marketlift.com.br/categories/photographic/v1/tablets.webp',
    background: Color(0xFFECFEFF),
    cover: false,
  ),
  'tickets-events': CategoryPhoto(
    '/images/categories/tickets-events.webp',
    background: Color(0xFFF5F3FF),
    cover: true,
  ),
  'toys-games': CategoryPhoto(
    '/images/categories/toys-games.webp',
    background: Color(0xFFF0F9FF),
    cover: true,
  ),
  'trades-labor': CategoryPhoto(
    '/images/categories/trades-labor.webp',
    background: Color(0xFFEFF6FF),
    cover: true,
  ),
  'trucks-commercial-vehicles': CategoryPhoto(
    'https://assets.marketlift.com.br/categories/photographic/v1/trucks-commercial-vehicles.webp',
    background: Color(0xFFFFF7ED),
    cover: false,
  ),
  'tvs-video': CategoryPhoto(
    'https://assets.marketlift.com.br/categories/photographic/v1/tvs-video.webp',
    background: Color(0xFFEEF2FF),
    cover: false,
  ),
  'vehicle-accessories': CategoryPhoto(
    '/images/categories/vehicle-accessories.webp',
    background: Color(0xFFFFF7ED),
    cover: true,
  ),
  'vehicle-parts': CategoryPhoto(
    'https://assets.marketlift.com.br/categories/photographic/v1/vehicle-parts.webp',
    background: Color(0xFFFFF7ED),
    cover: false,
  ),
  'vehicles': CategoryPhoto(
    'https://assets.marketlift.com.br/categories/photographic/v1/vehicles.webp',
    background: Color(0xFFFFF7ED),
    cover: false,
  ),
  'watches-jewelry': CategoryPhoto(
    'https://assets.marketlift.com.br/categories/photographic/v1/watches-jewelry.webp',
    background: Color(0xFFFDF2F8),
    cover: false,
  ),
  'womens-fashion': CategoryPhoto(
    'https://assets.marketlift.com.br/categories/photographic/v1/womens-fashion.webp',
    background: Color(0xFFFDF2F8),
    cover: false,
  ),
};

CategoryPhoto? categoryPhotoFor(String id) => _photos[id];
