# StockPilot v2.02

## Klassik görünüş

Alış siyahısında hər kart bir ədədin çəkisini və gözlənilən xalis qazancını göstərir. Faktiki qazanc satılan miqdara görə hesablanır. Kassa bir neçə məhsulu eyni anda satmağa imkan verir. Tarixçədə hər məhsul ayrıca sətirdə göstərilir.

## Mövcud saytı yeniləmək

Bu paket Cloudflare Worker və D1 üçün nəzərdə tutulub. Orijinal Worker adı, D1 identifikatoru və cron planı saxlanılıb. npm versiyası 2.0.2, sayt və API versiyası 2.02-dir.

1. Yeniləmədən əvvəl D1-in ehtiyat nüsxəsini götürün. Mövcud bazanı və AUTH_SECRET dəyərini saxlayın. Bazanı sıfırlamayın.
2. Bütün faylları, o cümlədən .assetsignore faylını birlikdə yeniləyin. Köhnə faylları yeni paketə əlavə etməyin.
3. Node.js 22.13 və ya daha yeni mühitdə layihə qovluğunda `npm test` işlədin. Testlər yaddaşdakı SQLite bazası və sadələşdirilmiş səhifə elementləri ilə işləyir.
4. wrangler.jsonc daxilində DB bağlantısını öz hesabınızla tutuşdurun. İlk quraşdırmada D1-də schema.sql icra edin və AUTH_SECRET yaradın. Mövcud layihədə əlavə cədvəllər ilk uyğun API sorğularında avtomatik yaradılır.
5. Cloudflare hesabınıza bağlı mühitdə `npx wrangler deploy` işlədin. Açıq səhifələri yeniləyin. /api/version cavabında 2.02 göründüyünü yoxlayın. Köhnə mağaza səhifəsi yeni qiymət yoxlaması üçün yenidən açılmalıdır.

## Məhsulun hesablanması

Məhsulun sayını, xarici valyutada bir ədədin alış qiymətini, manatla bir ədədin satış qiymətini və bir ədədin çəkisini qramla yazın. Əlavə xərcləri manatla bir ədədə bölərək daxil edin. Məsələn, 5 ədəd üçün ümumi 5 ₼ qablaşdırma xərci varsa, xanaya 1 yazın.

Karqo ilkin alınan say × bir ədədin çəkisi üzrə hesablanır. Satış qalan stoku azaldır. İlkin say eyni qaldığı müddətdə satış karqo tarifini dəyişmir. Köhnə verilənlərdə weight ümumi çəki olaraq qalır. Redaktə zamanı ilkin saya bölünür. Yeni məhsullar unitWeightG istifadə edir. Excel idxalında “1 ədədin çəkisi (qram)” və qısa “Çəki” sütunları bir ədədə aiddir. Köhnə Excel-də ümumi çəki varsa idxaldan əvvəl saya bölün.

Xalis qazanc = satış qiyməti − alışın manat qarşılığı − bir ədədə düşən karqo − daxil edilmiş əlavə xərc. Daxil edilməmiş vergi, reklam, bank və digər xərclər avtomatik çıxılmır. Çatdırılma haqqı məhsul gəlirinə daxil deyil. Partiya hesabı yuvarlaqlaşdırılmamış maya ilə aparılır. Ayrı-ayrı satışlar qəpiyə yuvarlaqlaşdırıldığı üçün cəmdə kiçik fərq mümkündür. Faktiki nəticəyə əl ilə qeyd olunan və çatdırılmış mağaza satışları daxildir. Əvvəlki satış qeydləri saxlanılır.

## Mağaza və yaddaş

Satışda olan məhsul aktiv rezervlər çıxıldıqdan sonra qalan say qədər sifariş edilə bilər. Stokdan artıq sifariş üçün “Ön sifarişlə” seçin. Sıfır qiymətli, satışdan çıxarılmış və qaralama məhsullar mağazada görünmür. İstifadəçi açıq səbətdə qiymət dəyişəndə yeni məbləği yenidən təsdiq edir. QR kod lokal yaradılır. Kart seçimi təhvil zamanı ödənişdir.

Yeni məhsul şəkilləri ayrıca saxlanılır. IMAGES adlı R2 bağlantısı varsa həmin yaddaş, əks halda D1-də catalog_images istifadə olunur. Əvvəlki şəkillər avtomatik daşınmır. D1 profil şəkli limiti 1 MB-dır. Köhnə məlumat modelinə uyğun olaraq məhsullar və satışlar üçün 1.8 MB JSON həddi qalır. Silinən məhsulun şəkli əvvəlki sifarişlərdə istifadə oluna bildiyindən avtomatik silinmir.

## Əlavə inteqrasiyalar

Ödənişli əl axtarışı üçün OPENAI_API_KEY, istəyə görə OPENAI_MODEL, TRY çevirməsi üçün FX_TRY_AZN təyin edin. Avtomatik yoxlama pulsuz axtarışdan istifadə edir. Son 90 gün ərzində hər axtarış üsulu üzrə son 5 yoxlama göstərilir. Tarixçə yeniləmədən sonra toplanır. Qiymət müqayisəsi təxminidir. WhatsApp üçün WA_TOKEN, WA_PHONE_NUMBER_ID və WA_TEMPLATE_NAME lazımdır. Məxfi dəyərləri layihəyə yazmayın.

QR kitabxanası Kazuhiko Arase tərəfindən hazırlanmış QRCode for JavaScript əsasında qrcode-terminal paketindən uyğunlaşdırılıb. Lisenziya qr.js daxilindədir.
