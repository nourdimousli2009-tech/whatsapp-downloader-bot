const { default: makeWASocket, useMultiFileAuthState, delay } = require('@whiskeysockets/baileys');
const pino = require('pino');
const axios = require('axios');
const readline = require('readline');

async function startBot() {
    // إدارة جلسة تسجيل الدخول وحفظها في السيرفر
    const { state, saveCreds } = await useMultiFileAuthState('auth_info_baileys');

    const sock = makeWASocket({
        logger: pino({ level: 'silent' }),
        auth: state,
        printQRInTerminal: false // إيقاف الـ QR والاعتماد على كود الحروف لسهولة التوصيل
    });

    // طلب كود التوصيل عبر رقم الهاتف إذا لم يكن مسجلاً من قبل
    if (!sock.authState.creds.registered) {
        console.log('\n==================================================');
        // ملاحظة للسيرفر: يجب إدخال رقم البوت مع رمز الدولة في الـ Logs عند تشغيله لأول مرة
        console.log('📱 212645678296);
        console.log('⏳ جاري تهيئة طلب كود التوصيل من سيرفرات واتساب...');
        
        // يمكنك استبدال الرقم بالأسفل برقمك مباشرة ليعمل تلقائياً بدون كتابته يدوياً في السيرفر
        // مثال: const phoneNumber = "212600000000";
        const phoneNumber = "ضع_رقم_هاتفك_مع_رمز_الدولة_هنا"; 
        
        if (phoneNumber !== "ضع_رقم_هاتفك_مع_رمز_الدولة_هنا") {
            await delay(3000);
            const code = await sock.requestPairingCode(phoneNumber.trim());
            console.log(`\n🔑 كود الربط الخاص بك هو: 【 ${code} 】`);
            console.log('==================================================\n');
        }
    }

    sock.ev.on('creds.update', saveCreds);

    sock.ev.on('connection.update', (update) => {
        const { connection } = update;
        if (connection === 'close') {
            console.log('🔄 تم قطع الاتصال بالسيرفر، جاري إعادة التشغيل تلقائياً...');
            startBot();
        } else if (connection === 'open') {
            console.log('✅ تم ربط البوت بالواتساب بنجاح! يعمل الآن على السيرفر السحابي 24 ساعة.');
        }
    });

    sock.ev.on('messages.upsert', async m => {
        const msg = m.messages;
        if (!msg.message || msg.key.fromMe) return;

        const from = msg.key.remoteJid;
        const text = msg.message.conversation || msg.message.extendedTextMessage?.text || "";
        
        // التحقق مما إذا كانت الرسالة تحتوي على رابط لتوفير استهلاك السيرفر
        if (!text.startsWith('http://') && !text.startsWith('https://')) return;

        // 1. روابط متجر تطبيقات Google Play (تحويلها إلى ملف APK مباشرة)
        if (text.includes('://google.com')) {
            await sock.sendMessage(from, { text: '⏳ جاري جلب ملف الـ APK للتطبيق من متجر Google Play، انتظر ثواني...' });
            try {
                const urlObj = new URL(text);
                const packageId = urlObj.searchParams.get('id');
                if (!packageId) throw new Error("Invalid Package ID");
                
                // سيرفر معالجة وتحويل حزم جوجل بلاي لملفات مباشرة
                const apkUrl = `https://dreaded.site{packageId}`;
                const apiRes = await axios.get(apkUrl);
                
                if (apiRes.data && apiRes.data.result && apiRes.data.result.download_link) {
                    await sock.sendMessage(from, { 
                        document: { url: apiRes.data.result.download_link }, 
                        mimetype: 'application/vnd.android.package-archive', 
                        fileName: `${apiRes.data.result.name || 'App'}.apk` 
                    });
                } else {
                    const fallbackUrl = `https://apkcombo.com{packageId}`;
                    await sock.sendMessage(from, { text: `❌ تعذر التنزيل التلقائي المباشر. يمكنك استخدام الرابط اليدوي الآمن:\n${fallbackUrl}` });
                }
            } catch (error) {
                await sock.sendMessage(from, { text: '❌ عذراً، فشل تحميل التطبيق. تأكد من أن التطبيق مجاني تماماً.' });
            }
            return;
        }

        // 2. روابط الفيديوهات (YouTube, Instagram, Facebook, X/Twitter)
        const platforms = ['youtube.com', 'youtu.be', 'instagram.com', 'facebook.com', 'fb.watch', 'x.com', 'twitter.com'];
        if (platforms.some(p => text.includes(p))) {
            await sock.sendMessage(from, { text: '⏳ جاري تحميل الفيديو من المنصة ومعالجته لهاتف الأندرويد...' });
            try {
                // سيرفر تحميل ميديا شامل متصل بـ آلية yt-dlp السحابية
                const videoUrl = `https://dreaded.site{encodeURIComponent(text)}`;
                const response = await axios.get(videoUrl);
                
                if (response.data && response.data.result && response.data.result.media_url) {
                    await sock.sendMessage(from, { 
                        video: { url: response.data.result.media_url }, 
                        caption: '✅ تم تحميل الفيديو بنجاح وحفظه في استوديو الأندرويد!' 
                    });
                } else {
                    await sock.sendMessage(from, { text: '❌ تعذر استخراج الفيديو. تأكد أن الفيديو عام وليس في حساب خاص (Private).' });
                }
            } catch (error) {
                await sock.sendMessage(from, { text: '❌ حدث خطأ مؤقت في سيرفر التحميل الخارجي. يرجى المحاولة لاحقاً.' });
            }
            return;
        }
    });
}

startBot();
