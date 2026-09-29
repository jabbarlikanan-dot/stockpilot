# V47 — OpenAI ilə AI Alış

Təmizlənmiş paket aktiv funksiyaları saxlayır; köhnə qeydlər, yoxlama şəkilləri və istifadə edilməyən skriptlər çıxarılıb. Dizaynın rəngləri və grid strukturu dəyişdirilməyib.

## Aktivləşdirmə

1. Yenilənmiş layihəni mövcud Cloudflare Worker-ə deploy edin. Mövcud D1 bazasını saxlayın; bazanı sıfırlamaq lazım deyil. Yeni sütunlar avtomatik əlavə edilir.
2. Worker → Settings → Variables and Secrets → Add: **Secret**, ad **OPENAI_API_KEY**, dəyər yeni OpenAI API açarı. Dəyişikliyi tətbiq/deploy edin. Açarı HTML, JavaScript, wrangler.jsonc və ya Git-ə yazmayın.
3. İstəyə bağlı adi environment variable: **OPENAI_MODEL**. Default `gpt-4.1-mini`; dəyişdikdə Responses API + `web_search` dəstəyi olan model seçin.
4. AI Alış səhifəsini yeniləyin. “OpenAI açarı əlavə edilib” yalnız server konfiqurasiyasını bildirir; işlək açar və API balansı ilk sorğuda yoxlanır.
5. Məhsul kartındakı **AI ilə axtar** düyməsini basın. Bu əməliyyat ödənişlidir. ChatGPT abunəliyi ayrıca API balansını əvəz etmir.

Söhbətdə paylaşılmış əvvəlki açarı ləğv edib yeni açar istifadə edin. Bu ZIP-də açar yoxdur.

## İş prinsipi

- Mövcud **İndi yoxla**, **Hamısını yoxla** və cron/avtomatik izləmə pulsuz axtarışdan istifadə etməyə davam edir.
- **AI ilə axtar** yalnız seçilmiş məhsul üçün OpenAI Responses API-də web axtarışı çağırır. Məhsul adı və ölkə göndərilir; müştəri məlumatları, satış tarixçəsi və alış mayası göndərilmir.
- Modelin yazdığı qiymətlər hesablamaya götürülmür. Faktiki web axtarışının mənbə linkləri seçilir, icazəli satıcıların səhifələri yenidən oxunur; məhsul adı, ölçüsü, stok, yeni məhsul statusu və valyuta yoxlanır.
- **AI axtarış mənbələri** kliklənən linklərdir; hamısı təsdiqlənmiş qiymət demək deyil. Bloklanan və strukturlaşdırılmış qiyməti olmayan səhifələr maya hesabına daxil edilmir. Bu səbəbdən axtarış mənbələri olsa da uyğun qiymət tapılmaya bilər.
- ABŞ/USD və Türkiyə/TRY üçün mövcud maya/karqo qaydaları qalır. TRY üçün `FX_TRY_AZN` tələb olunur. Satıcının daxili çatdırılması, vergi, gömrük və digər əlavə xərclər daxil deyil.
- Son yoxlama növü və AI mənbələri bazada saxlanır; növbəti pulsuz yoxlama həmin məhsulun son nəticəsini yeniləyir.

## Xərc nəzarəti

- Hər AI sorğusunda maksimum 1 web tool çağırışı, 1200 çıxış tokeni; avtomatik ödənişli təkrar yoxdur.
- Eyni məhsul üçün 120 saniyədə 1 cəhd; hesab üçün saatda 10, bütün Worker üçün saatda 60 cəhd. Bunlar sorğu limitləridir, pul büdcəsi deyil. OpenAI layihəsində ayrıca xərc limitlərini izləyin.
- Server sorğusunun vaxt limiti 45 saniyədir. Timeout və ya bağlantının kəsilməsi provayderdə işlənmiş sorğunun ödənişini avtomatik ləğv etmir.
- 401: açar; 429: balans/limit; 403/404: model icazəsi; 400: modelin API uyğunluğu. Provayderin xam xəta mətnləri brauzerə ötürülmür.

## Yoxlama

`npm test` — əvvəlki 40 test və 10 OpenAI testi.
`npm run test:browser` — mövcud səhifələr, mobil ekran və mock OpenAI ilə düymə → server → qiymət → mənbə axını.

Canlı OpenAI açarı ilə sorğu və Cloudflare deploy bu paket hazırlanarkən edilməyib. Testlər real API xərci yaratmayan mock cavablarla aparılıb.

Rəsmi API sənədi: https://developers.openai.com/api/docs/guides/tools-web-search
