/**
 * قراءة موقع الجهاز لحظة فتح الزيارة.
 * التحقق النهائي من النطاق على السيرفر — القيمة هنا للقراءة فقط.
 */
export function getCurrentPosition(options = {}) {
  if (!navigator.geolocation) {
    return Promise.reject(new Error('جهازك لا يدعم تحديد الموقع. افتح التطبيق من متصفح يدعم GPS.'));
  }
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(
      (position) => resolve({
        latitude: Number(position.coords.latitude.toFixed(7)),
        longitude: Number(position.coords.longitude.toFixed(7)),
        accuracy: Number(position.coords.accuracy.toFixed(2)),
      }),
      (error) => reject(new Error(locationErrorMessage(error))),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0, ...options },
    );
  });
}

function locationErrorMessage(error) {
  switch (error && error.code) {
    case 1:
      return 'لازم تسمح للتطبيق بالوصول لموقعك عشان تقدر تفتح الزيارة. فعّل الموقع من إعدادات المتصفح.';
    case 2:
      return 'تعذر تحديد موقعك حاليًا. تأكد من تشغيل GPS وحاول مرة أخرى.';
    case 3:
      return 'تحديد الموقع أخذ وقتًا أطول من المتوقع. حاول مرة أخرى في مكان مفتوح.';
    default:
      return 'تعذر قراءة موقعك. حاول مرة أخرى.';
  }
}
