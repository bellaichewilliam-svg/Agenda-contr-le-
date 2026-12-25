// Mixo studio : créer son accompagnement, apprendre ses accords, s'enregistrer. Tout est rangé dans le dossier du morceau (carnet).
/* global I18N, LS, S, P, t, esc, icon, fmt, $, toast, route, sheet, closeSheet, afterNav, IDB, IN_APP, curInstr, workOf, workSet, workRemove, booked, Ch, Band, Ear, loadingBox */
Object.assign(I18N.fr, {
  sb: 'Studio', sbNew: 'Créer un backing track', sbNewS: 'Choisissez un style et des accords, le groupe joue', sbMine: 'Mon accompagnement', sbMineS: 'Accords, groupe, enregistrement', sbMk: 'Créer l\'accompagnement de ce morceau', sbMkS: 'Tapez ou trouvez les accords, le groupe les joue à votre vitesse', sbOpen: 'Ouvrir le studio',
  sbHow: 'Comment voulez-vous commencer ?', sbPre: 'Grilles connues', sbPreS: 'Pop, blues, jazz, bossa…', sbPaste: 'Coller ou écrire des accords', sbPasteS: 'Am F C G, ou une page avec paroles', sbFind: 'Trouver les accords d\'un son', sbFindS: 'Mixo écoute un fichier ou le micro', sbWeb: 'Chercher les accords sur Internet', sbWebS: 'Ouvre Google ; copiez, puis collez ici',
  tbPlay: 'Jouer', tbCh: 'Apprendre', tbEd: 'Composer', tbTk: 'Mes prises', sbNext: 'Ensuite', sbAll: 'Tout le morceau', sbSpeed: 'Vitesse', sbUp: 'Accélère tout seul', sbUpS: 'Un peu plus vite à chaque tour', sbTr: 'Tonalité', sbCapo: 'Capo', sbCapoN: 'Sans capo', sbCapoT: n => 'Capo ' + n + ' : accords plus faciles', sbCapoOn: n => 'Capo ' + n + ' : jouez les accords affichés', sbMix: 'Le groupe', drums: 'Batterie', bass: 'Basse', keys: 'Claviers', guitar: 'Guitare', click: 'Métronome', sbMe: 'Je joue', sbMeS: 'cet instrument est coupé',
  sbSolf: 'Do Ré Mi', sbEasy: 'Accords simplifiés', sbSwitch: 'Changement à travailler', sbSwitchS: 'Les deux accords tournent en boucle, de plus en plus vite', sbScale: 'Pour improviser', maj: 'majeur', min: 'mineur', sc_pmin: 'Pentatonique mineure', sc_pmaj: 'Pentatonique majeure', sc_blues: 'Gamme blues', sc_min: 'Gamme mineure', sc_maj: 'Gamme majeure', sbPlan: 'Votre plan', p1: 'Écouter chaque accord', p2: 'Jouer lentement (60 %)', p3: 'Jouer à la vraie vitesse', p4: 'S\'enregistrer', sbTouch: 'Touchez un accord pour l\'entendre', sbTun: 'Accordeur',
  sbStyle: 'Style', sbTempo: 'Tempo', sbTap: 'Tapez le rythme', sbKey: 'Tonalité', sbSecs: 'Structure', sbAdd: 'Ajouter une partie', sbBar: 'Mesure', sbName: 'Nom', sbE0: 'Calme', sbE1: 'Normal', sbE2: 'Fort', sbDup: 'Copier la partie', sbDel: 'Supprimer la partie', sbDelBar: 'Supprimer la mesure', sbTwo: 'Deux accords dans la mesure', sbRoot: 'Note', sbType: 'Type', sbInKey: 'Dans la tonalité', sbLib: 'Remplacer par…', sbUndo: 'Annuler', sbUndone: 'Grille d\'avant remise', sbTimes: 'fois',
  sbRec: 'S\'enregistrer', sbRecS: 'Mettez un casque : le micro n\'entendra que vous.', sbRecOn: 'Enregistrement…', sbTkE: 'Aucune prise. Jouez sur le groupe, enregistrez-vous, puis comparez.', sbTk: n => 'Prise ' + n, sbLat: 'Décalage', sbLatS: 'Si vous sonnez en retard ou en avance sur le groupe', sbVolMe: 'Mon volume', sbTkSaved: 'Prise gardée sur ce téléphone', sbNoMic: 'Mixo n\'a pas accès au micro. Autorisez-le dans les réglages du téléphone.', sbNoMicA: 'Le micro demande la dernière version de l\'appli Mixo. Mettez-la à jour depuis la bibliothèque.', sbExp: 'Garder en fichier audio', sbExpW: 'Préparation du fichier…', sbExpA: 'Le fichier demande la dernière version de l\'appli Mixo.', sbExpD: 'Fichier enregistré dans Téléchargements',
  sbDl: 'Supprimer', sbT: 'Mon morceau', sbErr: 'Les sons n\'ont pas pu se charger. Vérifiez la connexion.', sbLis: 'Écouter avec le micro', sbLisS: 'La chanson passe sur une enceinte ou un autre appareil, le téléphone à côté', sbFile: 'Choisir un fichier audio', sbFileS: 'Une chanson enregistrée sur ce téléphone', sbLisN: 'Jouez la chanson à côté du téléphone. Une minute suffit pour un couplet et un refrain.', sbLisEnd: 'Trouver les accords', sbAna: 'Mixo cherche les accords…', sbAnaNo: 'Mixo n\'a pas reconnu d\'accords. Rapprochez le téléphone, ou essayez un passage avec tout le groupe.', sbAnaOk: n => n + ' mesures trouvées', sbAna1: 'Résultat plutôt sûr. Écoutez et corrigez ce qui sonne faux.', sbAna2: 'Résultat à vérifier : certains accords sont incertains.', sbHalf: 'Tempo ÷ 2', sbDbl: 'Tempo × 2', sbUse: 'Mettre dans mon morceau', sbOrigF: 'La chanson', sbBandF: 'Le groupe', sbVoc: 'Baisser la voix', sbLoc: 'Le son reste sur ce téléphone, il n\'est jamais envoyé.',
  sbMel: 'Attraper une mélodie', sbMelS: 'Jouez ou chantez un solo note par note : Mixo écrit les notes', sbMelN: 'Une seule note à la fois, sans le groupe autour.', sbMelNo: 'Aucune note claire entendue.', sbMelK: 'Garder dans mes notes', sbStop: 'Arrêter', tnPlay: 'Jouez une corde', tnOk: 'Juste', tnLow: 'Trop bas, tendez', tnHi: 'Trop haut, détendez', sbOwn: 'Mes paroles', sbOwnP: 'Écrivez vos paroles ici…',
  g_pop: 'Pop (la plus connue)', g_sad: 'Pop triste', g_rock: 'Rock', g_blues: 'Blues 12 mesures', g_mblues: 'Blues mineur', g_251: 'Jazz 2-5-1', g_anat: 'Anatole', g_doo: 'Années 50', g_anda: 'Andalouse', g_canon: 'Canon', g_bossa: 'Bossa', g_soul: 'Soul', g_folk: 'Folk', g_epic: 'Épique', g_orient: 'Orientale', g_reggae: 'Reggae'
});
Object.assign(I18N.he, {
  sb: 'אולפן', sbNew: 'ליצור פלייבק', sbNewS: 'בוחרים סגנון ואקורדים, והלהקה מנגנת', sbMine: 'הליווי שלי', sbMineS: 'אקורדים, להקה, הקלטה', sbMk: 'ליצור ליווי לשיר הזה', sbMkS: 'כותבים או מוצאים את האקורדים, והלהקה מנגנת במהירות שלכם', sbOpen: 'לפתוח את האולפן',
  sbHow: 'איך להתחיל?', sbPre: 'מהלכים מוכרים', sbPreS: 'פופ, בלוז, ג\'אז, בוסה…', sbPaste: 'להדביק או לכתוב אקורדים', sbPasteS: 'Am F C G, או דף עם מילים', sbFind: 'למצוא אקורדים מתוך צליל', sbFindS: 'Mixo מקשיב לקובץ או למיקרופון', sbWeb: 'לחפש אקורדים באינטרנט', sbWebS: 'נפתח גוגל; מעתיקים ומדביקים כאן',
  tbPlay: 'לנגן', tbCh: 'ללמוד', tbEd: 'להלחין', tbTk: 'ההקלטות', sbNext: 'הבא', sbAll: 'כל השיר', sbSpeed: 'מהירות', sbUp: 'מאיץ לבד', sbUpS: 'קצת יותר מהר בכל סיבוב', sbTr: 'סולם', sbCapo: 'קאפו', sbCapoN: 'בלי קאפו', sbCapoT: n => 'קאפו ' + n + ': אקורדים קלים יותר', sbCapoOn: n => 'קאפו ' + n + ': נגנו את האקורדים שמוצגים', sbMix: 'הלהקה', drums: 'תופים', bass: 'בס', keys: 'קלידים', guitar: 'גיטרה', click: 'מטרונום', sbMe: 'אני מנגן', sbMeS: 'הכלי הזה מושתק',
  sbSolf: 'דו רה מי', sbEasy: 'אקורדים פשוטים', sbSwitch: 'מעבר לתרגול', sbSwitchS: 'שני האקורדים חוזרים, מהר יותר ויותר', sbScale: 'לאלתור', maj: 'מז\'ור', min: 'מינור', sc_pmin: 'פנטטוני מינורי', sc_pmaj: 'פנטטוני מז\'ורי', sc_blues: 'סולם בלוז', sc_min: 'סולם מינורי', sc_maj: 'סולם מז\'ורי', sbPlan: 'התוכנית שלכם', p1: 'להקשיב לכל אקורד', p2: 'לנגן לאט (60%)', p3: 'לנגן במהירות האמיתית', p4: 'להקליט את עצמכם', sbTouch: 'געו באקורד כדי לשמוע אותו', sbTun: 'טיונר',
  sbStyle: 'סגנון', sbTempo: 'טמפו', sbTap: 'הקישו את הקצב', sbKey: 'סולם', sbSecs: 'מבנה', sbAdd: 'להוסיף חלק', sbBar: 'תיבה', sbName: 'שם', sbE0: 'רגוע', sbE1: 'רגיל', sbE2: 'חזק', sbDup: 'להעתיק את החלק', sbDel: 'למחוק את החלק', sbDelBar: 'למחוק את התיבה', sbTwo: 'שני אקורדים בתיבה', sbRoot: 'צליל', sbType: 'סוג', sbInKey: 'בסולם', sbLib: 'להחליף ב…', sbUndo: 'ביטול', sbUndone: 'האקורדים הקודמים חזרו', sbTimes: 'פעמים',
  sbRec: 'להקליט', sbRecS: 'שימו אוזניות: המיקרופון ישמע רק אתכם.', sbRecOn: 'מקליט…', sbTkE: 'אין הקלטות. נגנו עם הלהקה, הקליטו והשוו.', sbTk: n => 'הקלטה ' + n, sbLat: 'הזזה', sbLatS: 'אם אתם נשמעים מוקדם או מאוחר ביחס ללהקה', sbVolMe: 'העוצמה שלי', sbTkSaved: 'ההקלטה נשמרה בטלפון הזה', sbNoMic: 'ל־Mixo אין גישה למיקרופון. אשרו אותה בהגדרות הטלפון.', sbNoMicA: 'למיקרופון צריך את הגרסה האחרונה של אפליקציית Mixo. עדכנו מהספרייה.', sbExp: 'לשמור כקובץ שמע', sbExpW: 'מכין את הקובץ…', sbExpA: 'לקובץ צריך את הגרסה האחרונה של אפליקציית Mixo.', sbExpD: 'הקובץ נשמר בהורדות',
  sbDl: 'למחוק', sbT: 'השיר שלי', sbErr: 'הצלילים לא נטענו. בדקו את החיבור.', sbLis: 'להקשיב עם המיקרופון', sbLisS: 'השיר מתנגן ברמקול או במכשיר אחר, והטלפון לידו', sbFile: 'לבחור קובץ שמע', sbFileS: 'שיר ששמור בטלפון הזה', sbLisN: 'נגנו את השיר ליד הטלפון. דקה מספיקה לבית ולפזמון.', sbLisEnd: 'למצוא את האקורדים', sbAna: 'Mixo מחפש את האקורדים…', sbAnaNo: 'Mixo לא זיהה אקורדים. קרבו את הטלפון או נסו קטע עם כל הלהקה.', sbAnaOk: n => 'נמצאו ' + n + ' תיבות', sbAna1: 'תוצאה די בטוחה. הקשיבו ותקנו מה שלא נשמע נכון.', sbAna2: 'כדאי לבדוק: חלק מהאקורדים לא בטוחים.', sbHalf: 'טמפו ÷ 2', sbDbl: 'טמפו × 2', sbUse: 'להכניס לשיר שלי', sbOrigF: 'השיר', sbBandF: 'הלהקה', sbVoc: 'להנמיך את השירה', sbLoc: 'הצליל נשאר בטלפון הזה ולא נשלח לשום מקום.',
  sbMel: 'לתפוס מנגינה', sbMelS: 'נגנו או שירו סולו צליל אחר צליל: Mixo כותב את הצלילים', sbMelN: 'צליל אחד בכל פעם, בלי להקה ברקע.', sbMelNo: 'לא נשמע צליל ברור.', sbMelK: 'לשמור בהערות שלי', sbStop: 'לעצור', tnPlay: 'נגנו מיתר', tnOk: 'מכוון', tnLow: 'נמוך מדי, למתוח', tnHi: 'גבוה מדי, לשחרר', sbOwn: 'המילים שלי', sbOwnP: 'כתבו כאן את המילים…',
  g_pop: 'פופ (הכי מוכר)', g_sad: 'פופ עצוב', g_rock: 'רוק', g_blues: 'בלוז 12 תיבות', g_mblues: 'בלוז מינורי', g_251: 'ג\'אז 2-5-1', g_anat: 'ריתם צ\'יינג\'ס', g_doo: 'שנות ה־50', g_anda: 'אנדלוסי', g_canon: 'קנון', g_bossa: 'בוסה', g_soul: 'סול', g_folk: 'פולק', g_epic: 'אפי', g_orient: 'מזרחי', g_reggae: 'רגאיי'
});
Object.assign(I18N.ru, {
  sb: 'Студия', sbNew: 'Создать минусовку', sbNewS: 'Выберите стиль и аккорды, группа играет', sbMine: 'Мой аккомпанемент', sbMineS: 'Аккорды, группа, запись', sbMk: 'Создать аккомпанемент к треку', sbMkS: 'Введите или найдите аккорды, группа сыграет в вашем темпе', sbOpen: 'Открыть студию',
  sbHow: 'С чего начнём?', sbPre: 'Известные гармонии', sbPreS: 'Поп, блюз, джаз, босса…', sbPaste: 'Вставить или написать аккорды', sbPasteS: 'Am F C G или страница с текстом', sbFind: 'Найти аккорды по звуку', sbFindS: 'Mixo слушает файл или микрофон', sbWeb: 'Искать аккорды в интернете', sbWebS: 'Откроется Google; скопируйте и вставьте сюда',
  tbPlay: 'Играть', tbCh: 'Учить', tbEd: 'Сочинять', tbTk: 'Записи', sbNext: 'Далее', sbAll: 'Весь трек', sbSpeed: 'Скорость', sbUp: 'Ускоряется сам', sbUpS: 'Чуть быстрее с каждым кругом', sbTr: 'Тональность', sbCapo: 'Каподастр', sbCapoN: 'Без каподастра', sbCapoT: n => 'Каподастр ' + n + ': аккорды проще', sbCapoOn: n => 'Каподастр ' + n + ': играйте показанные аккорды', sbMix: 'Группа', drums: 'Ударные', bass: 'Бас', keys: 'Клавиши', guitar: 'Гитара', click: 'Метроном', sbMe: 'Играю я', sbMeS: 'инструмент выключен',
  sbSolf: 'До Ре Ми', sbEasy: 'Упрощённые аккорды', sbSwitch: 'Трудный переход', sbSwitchS: 'Два аккорда по кругу, всё быстрее', sbScale: 'Для импровизации', maj: 'мажор', min: 'минор', sc_pmin: 'Минорная пентатоника', sc_pmaj: 'Мажорная пентатоника', sc_blues: 'Блюзовая гамма', sc_min: 'Минорная гамма', sc_maj: 'Мажорная гамма', sbPlan: 'Ваш план', p1: 'Послушать каждый аккорд', p2: 'Играть медленно (60 %)', p3: 'Играть в настоящем темпе', p4: 'Записать себя', sbTouch: 'Нажмите на аккорд, чтобы услышать', sbTun: 'Тюнер',
  sbStyle: 'Стиль', sbTempo: 'Темп', sbTap: 'Отстучите ритм', sbKey: 'Тональность', sbSecs: 'Структура', sbAdd: 'Добавить часть', sbBar: 'Такт', sbName: 'Название', sbE0: 'Тихо', sbE1: 'Обычно', sbE2: 'Громко', sbDup: 'Копировать часть', sbDel: 'Удалить часть', sbDelBar: 'Удалить такт', sbTwo: 'Два аккорда в такте', sbRoot: 'Нота', sbType: 'Тип', sbInKey: 'В тональности', sbLib: 'Заменить на…', sbUndo: 'Отменить', sbUndone: 'Прежние аккорды возвращены', sbTimes: 'раз',
  sbRec: 'Записать себя', sbRecS: 'Наденьте наушники: микрофон услышит только вас.', sbRecOn: 'Идёт запись…', sbTkE: 'Записей нет. Сыграйте с группой, запишите и сравните.', sbTk: n => 'Запись ' + n, sbLat: 'Сдвиг', sbLatS: 'Если вы звучите раньше или позже группы', sbVolMe: 'Моя громкость', sbTkSaved: 'Запись сохранена на этом телефоне', sbNoMic: 'У Mixo нет доступа к микрофону. Разрешите его в настройках телефона.', sbNoMicA: 'Для микрофона нужна последняя версия приложения Mixo. Обновите из медиатеки.', sbExp: 'Сохранить как аудиофайл', sbExpW: 'Готовим файл…', sbExpA: 'Для файла нужна последняя версия приложения Mixo.', sbExpD: 'Файл сохранён в загрузках',
  sbDl: 'Удалить', sbT: 'Мой трек', sbErr: 'Звуки не загрузились. Проверьте связь.', sbLis: 'Слушать микрофоном', sbLisS: 'Песня играет из колонки или другого устройства, телефон рядом', sbFile: 'Выбрать аудиофайл', sbFileS: 'Песня на этом телефоне', sbLisN: 'Включите песню рядом с телефоном. Минуты хватит на куплет и припев.', sbLisEnd: 'Найти аккорды', sbAna: 'Mixo ищет аккорды…', sbAnaNo: 'Mixo не узнал аккорды. Поднесите телефон ближе или возьмите место, где играет вся группа.', sbAnaOk: n => 'Найдено тактов: ' + n, sbAna1: 'Довольно надёжно. Послушайте и исправьте неточности.', sbAna2: 'Стоит проверить: часть аккордов под вопросом.', sbHalf: 'Темп ÷ 2', sbDbl: 'Темп × 2', sbUse: 'Вставить в мой трек', sbOrigF: 'Песня', sbBandF: 'Группа', sbVoc: 'Приглушить голос', sbLoc: 'Звук остаётся на этом телефоне и никуда не отправляется.',
  sbMel: 'Поймать мелодию', sbMelS: 'Сыграйте или спойте соло по одной ноте: Mixo запишет ноты', sbMelN: 'По одной ноте, без группы вокруг.', sbMelNo: 'Чёткой ноты не слышно.', sbMelK: 'Сохранить в заметки', sbStop: 'Стоп', tnPlay: 'Сыграйте струну', tnOk: 'Точно', tnLow: 'Низко, подтяните', tnHi: 'Высоко, ослабьте', sbOwn: 'Мой текст', sbOwnP: 'Пишите текст здесь…',
  g_pop: 'Поп (самая известная)', g_sad: 'Грустный поп', g_rock: 'Рок', g_blues: 'Блюз 12 тактов', g_mblues: 'Минорный блюз', g_251: 'Джаз 2-5-1', g_anat: 'Анатоль', g_doo: '50-е', g_anda: 'Андалузская', g_canon: 'Канон', g_bossa: 'Босса', g_soul: 'Соул', g_folk: 'Фолк', g_epic: 'Эпическая', g_orient: 'Восточная', g_reggae: 'Регги'
});
const STN = { pop: ['Pop', 'פופ', 'Поп'], rock: ['Rock', 'רוק', 'Рок'], ballad: ['Ballade', 'בלדה', 'Баллада'], folk: ['Folk', 'פולק', 'Фолк'], arpege: ['Arpèges', 'ארפג\'ו', 'Арпеджио'], blues: ['Blues', 'בלוז', 'Блюз'], slowblues: ['Blues lent', 'בלוז איטי', 'Медленный блюз'], jazz: ['Jazz swing', 'ג\'אז סווינג', 'Джаз свинг'], bossa: ['Bossa nova', 'בוסה נובה', 'Босса-нова'], funk: ['Funk', 'פאנק', 'Фанк'], soul: ['Soul / R&B', 'סול / R&B', 'Соул / R&B'], reggae: ['Reggae', 'רגאיי', 'Регги'], disco: ['Disco', 'דיסקו', 'Диско'], house: ['House', 'האוס', 'Хаус'], hiphop: ['Hip-hop', 'היפ הופ', 'Хип-хоп'], trap: ['Trap', 'טראפ', 'Трэп'], metal: ['Métal', 'מטאל', 'Метал'], country: ['Country', 'קאנטרי', 'Кантри'], waltz: ['Valse 3/4', 'ואלס 3/4', 'Вальс 3/4'], sixeight: ['Slow 6/8', 'סלואו 6/8', 'Слоу 6/8'], salsa: ['Salsa', 'סלסה', 'Сальса'], samba: ['Samba', 'סמבה', 'Самба'], orient: ['Oriental', 'מזרחי', 'Восточный'], gospel: ['Gospel', 'גוספל', 'Госпел'] };
const stName = id => (STN[id] || [id, id, id])[{ he: 1, ru: 2 }[S.lang] || 0];
// grilles connues : style conseillé et parties (des suites d'accords communes à des milliers de chansons)
const GR = {
  pop: ['pop', [['A', 1, 'C|G|Am|F'], ['B', 2, 'F|G|Em|Am|F|G|C|C']]], sad: ['ballad', [['A', 1, 'Am|F|C|G'], ['B', 2, 'F|G|Am|Am|F|G|C|E7']]], rock: ['rock', [['A', 1, 'E|D|A|E'], ['B', 2, 'A|D|E|E']]], blues: ['blues', [['A', 1, 'A7|D7|A7|A7|D7|D7|A7|A7|E7|D7|A7|E7']]], mblues: ['slowblues', [['A', 1, 'Am7|Am7|Am7|Am7|Dm7|Dm7|Am7|Am7|F7|E7|Am7|E7']]], 251: ['jazz', [['A', 1, 'Dm7|G7|Cmaj7|Cmaj7|Dm7|G7|Em7|A7']]],
  anat: ['jazz', [['A', 1, 'Cmaj7 Am7|Dm7 G7|Em7 A7|Dm7 G7'], ['B', 1, 'E7|A7|D7|G7']]], doo: ['sixeight', [['A', 1, 'C|Am|F|G']]], anda: ['arpege', [['A', 1, 'Am|G|F|E7']]], canon: ['ballad', [['A', 1, 'D|A|Bm|F#m|G|D|G|A']]], bossa: ['bossa', [['A', 1, 'Dm7|Dm7|G7|G7|Cmaj7|Fmaj7|Bm7b5|E7|Am7|A7']]], soul: ['soul', [['A', 1, 'Fmaj7|Em7|Dm7|Cmaj7'], ['B', 2, 'Fmaj7|G|Em7|Am7']]],
  folk: ['folk', [['A', 1, 'G|D|Em|C'], ['B', 2, 'C|G|D|D|C|G|D|G']]], epic: ['rock', [['A', 0, 'Em|C|G|D'], ['B', 2, 'C|D|Em|Em|C|D|G|B7']]], orient: ['orient', [['A', 1, 'Am|Am|Dm|E7'], ['B', 2, 'F|E7|Dm|E7']]], reggae: ['reggae', [['A', 1, 'G|D|Em|C']]]
};

/* ---------- Le morceau et sa grille ---------- */
const inst3 = () => { const c = curInstr(); return c === 'bass' ? 'bass' : ['piano', 'drums', 'vocals', 'violin', 'sax'].includes(c) ? 'piano' : 'guitar'; };
const dore = () => LS.get('solf', false);
const keyOf = b => Ch.findKey((b.secs || []).flatMap(s => s.b.flatMap(x => x.split(' ').map(c => ({ c: Ch.parse(c), w: s.r || 1 })))));
const bandKey = b => b.k ? { r: b.k[0], m: b.k[1] } : keyOf(b);
function makeBand(st, secs, tp) { const b = { st, tp: tp || Band.style(st).t, tr: 0, cp: 0, mix: {}, secs }; const k = keyOf(b); b.k = [k.r, k.m]; return b; }
const fromGrid = id => makeBand(GR[id][0], GR[id][1].map(([n, e, b]) => ({ n, e, r: 1, b: b.split('|') })));
const isOwn = vid => /^mx_/.test(vid);
const ownTr = title => ({ vid: 'mx_' + Date.now().toString(36), title: title || t('sbT'), artist: '', th: 'icons/icon-192.png' });
let undoB = null;
// accord affiché : transposé, simplifié si demandé, et comme on le joue avec le capo
const shown = (b, c, raw) => { let x = Ch.parse(c); if (!x) return null; if (b.easy && !raw) x = Ch.simple(x); const d = (b.tr || 0) - (raw ? 0 : b.cp || 0); return { r: (x.r + d + 24) % 12, q: x.q, b: x.b == null ? null : (x.b + d + 24) % 12 }; };
const showKey = b => { const k = bandKey(b); return { r: (k.r + (b.tr || 0) - (b.cp || 0) + 24) % 12, m: k.m }; };
const cname = (b, c) => { const x = shown(b, c); return x ? Ch.name(x, 0, showKey(b), dore()) : '—'; };
const diagram = (x, ins) => ins === 'piano' ? Ch.svgPiano(Ch.pianoKeys(x), x.r) : ins === 'bass' ? Ch.svgNeck(new Set(Ch.notes(x)), x.r, [40, 45, 50, 55], 0, 4, p => Ch.note(p, Ch.flatKey({ r: x.r, m: /^m(?!a)/.test(x.q) }), dore())) : (f => f ? Ch.svgGuitar(f, x) : '')(Ch.guitar(x)[0]);

/* ---------- Commencer ---------- */
// song : morceau du carnet, ou null pour une création
function studioStart(song) {
  const own = !song, w = song ? workOf(song.vid) || {} : {}, had = w.ch && Ch.parseSheet(w.ch).length;
  const go = (b, tl) => { const s = song || ownTr(tl); if (!own && w.band) undoB = { vid: s.vid, b: w.band }; workSet(s, { band: b, st: (workOf(s.vid) || {}).st || 'doing' }, true); LS.set('stTab', 'play'); const h = '#/studio/' + encodeURIComponent(s.vid); if (location.hash === h) route(true); else location.hash = h; };
  const opt = (k, ic, a, b) => `<button class="opt" data-k="${k}">${icon(ic)}<span class="lb">${esc(a)}<small>${esc(b)}</small></span></button>`;
  sheet(`<h4>${esc(t('sbHow'))}</h4>` + (had && !w.band ? opt('notes', 'edit_note', w.ch.split('\n')[0].slice(0, 40), t('wkNotes')) : '') + opt('grid', 'grid_view', t('sbPre'), t('sbPreS')) + opt('paste', 'content_paste', t('sbPaste'), t('sbPasteS')) + opt('find', 'hearing', t('sbFind'), t('sbFindS')) + (song && !isOwn(song.vid) ? opt('web', 'travel_explore', t('sbWeb'), t('sbWebS')) : ''), e => {
    const d = e.target.closest('[data-k]'); if (!d) return; const k = d.dataset.k;
    if (k === 'web') { window.open('https://www.google.com/search?q=' + encodeURIComponent(song.artist + ' ' + song.title + ' chords'), '_blank'); return; }
    closeSheet(); afterNav(() => {
      if (k === 'notes') go(makeBand('pop', Ch.parseSheet(w.ch)));
      if (k === 'grid') sheet(`<h4>${esc(t('sbPre'))}</h4><div class="gridl">${Object.keys(GR).map(id => `<button data-g="${id}"><b>${esc(t('g_' + id))}</b><small dir="ltr">${esc(GR[id][1][0][2].split('|').slice(0, 4).join('  '))}</small></button>`).join('')}</div>`, e2 => { const g = e2.target.closest('[data-g]'); if (g) { closeSheet(); afterNav(() => go(fromGrid(g.dataset.g), t('g_' + g.dataset.g))); } });
      if (k === 'paste') chordPaste(s => go(Object.assign(makeBand((w.band || {}).st || 'pop', s), w.band ? { tp: w.band.tp } : {})));
      if (k === 'find') findSheet(song, go);
    });
  });
}
function chordPaste(cb) {
  sheet(`<h4>${esc(t('sbPaste'))}</h4><div class="sub">${esc(t('sbPasteS'))}</div><textarea class="pst" id="pst" dir="ltr" rows="7" placeholder="Am F C G"></textarea><div class="pstv" id="pstv" dir="ltr"></div><button class="wknew" id="pst-ok" disabled>${esc(t('sbUse'))}</button>`);
  let r = []; $('#pst').oninput = e => { r = Ch.parseSheet(e.target.value); $('#pstv').textContent = r.map(s => s.n + ' : ' + s.b.slice(0, 12).join(' | ') + (s.b.length > 12 ? ' …' : '')).join('\n'); $('#pst-ok').disabled = !r.length; };
  $('#pst-ok').onclick = () => { closeSheet(); afterNav(() => cb(r)); };
}

/* ---------- Trouver les accords ---------- */
const micErr = e => toast(t(IN_APP && typeof window.MixoApp.saveFile !== 'function' ? 'sbNoMicA' : 'sbNoMic'));
function quiet() { Band.stop(); origStop(); if (typeof P !== 'undefined' && P.playing) { P.userPause = true; try { P.yt.pauseVideo(); } catch (e) {} } }
function findSheet(song, go) {
  sheet(`<h4>${esc(t('sbFind'))}</h4><div class="sub">${esc(t('sbLoc'))}</div><button class="opt" id="fd-f">${icon('audio_file')}<span class="lb">${esc(t('sbFile'))}<small>${esc(t('sbFileS'))}</small></span></button><button class="opt" id="fd-m">${icon('mic')}<span class="lb">${esc(t('sbLis'))}<small>${esc(t('sbLisS'))}</small></span></button><input type="file" id="fd-i" accept="audio/*,.mp3,.m4a,.wav,.ogg,.flac" hidden>`);
  const box = h => { const s = $('#sheet'); if (s) s.innerHTML = '<div class="grab"></div>' + h; return !!s; };
  const run = async (buf, blob) => {
    if (!box(`<h4>${esc(t('sbAna'))}</h4><div class="sub">${esc(t('sbLoc'))}</div><div class="anb"><i id="an-b"></i></div>`)) return;
    const me = $('#sheet'); let x, r; const show = async o => {
      r = await Ear.chords(x, p => { const b = $('#an-b'); if (b) b.style.width = Math.round(p * 100) + '%'; }, o); if ($('#sheet') !== me) return;
      if (!r || r.bars.length < 2) return box(`<h4>${esc(t('sbFind'))}</h4><div class="sub">${esc(t('sbAnaNo'))}</div>`);
      const uk = [...new Set(r.bars.join(' ').split(' '))].slice(0, 12);
      box(`<h4>${esc(t('sbAnaOk', r.bars.length))}</h4><div class="sub">${esc(t(r.sure > .55 ? 'sbAna1' : 'sbAna2'))}</div><div class="anr"><span>♩ = ${r.tempo}</span><span>${esc(Ch.keyName(r.key, 0, dore(), t('maj'), t('min')))}</span></div><div class="anc" dir="ltr">${uk.map(c => `<b>${esc(Ch.name(c, 0, r.key, dore()))}</b>`).join('')}</div><div class="anh"><button class="chip" data-t="0.5">${esc(t('sbHalf'))}</button><button class="chip" data-t="2">${esc(t('sbDbl'))}</button></div><button class="wknew" id="an-ok">${esc(t('sbUse'))}</button>`);
      $('#an-ok').onclick = () => { const secs = []; for (let i = 0; i < r.bars.length; i += 8) secs.push({ n: String(secs.length + 1), r: 1, e: 1, b: r.bars.slice(i, i + 8) }); const b = makeBand('pop', secs, Math.max(40, Math.min(220, r.tempo))); b.k = [r.key.r, r.key.m]; if (blob) b.bt = r.t; closeSheet(); afterNav(async () => { const s = song || ownTr(blob && blob.name ? blob.name.replace(/\.\w+$/, '').slice(0, 60) : ''); if (blob) { await IDB.set('aud:' + s.vid, blob); } song = s; if (!workOf(s.vid)) workSet(s, { st: 'doing' }, true); studioPut(s, b); }); };
      me.querySelectorAll('[data-t]').forEach(c => { c.onclick = () => { const tp = r.tempo * +c.dataset.t; if (tp >= 40 && tp <= 230) { box(`<h4>${esc(t('sbAna'))}</h4><div class="anb"><i id="an-b"></i></div>`); show({ tempo: tp }).catch(() => box(`<div class="sub">${esc(t('sbAnaNo'))}</div>`)); } }; });
    };
    try { x = await Ear.mono(buf); await show(); } catch (e) { if ($('#sheet') === me) box(`<h4>${esc(t('sbFind'))}</h4><div class="sub">${esc(t('sbAnaNo'))}</div>`); }
  };
  $('#fd-f').onclick = () => { Band.audio(); $('#fd-i').click(); };
  $('#fd-i').onchange = async e => { const f = e.target.files[0]; if (!f) return; quiet(); let b; try { b = await Ear.decode(f); } catch (x) { return toast(t('sbAnaNo')); } run(b, f); };
  $('#fd-m').onclick = async () => {
    Band.stop(); origStop(); let rec; try { rec = await Ear.record((m, s) => { const l = $('#rl-i'), z = $('#rl-t'); if (l) l.style.transform = `scale(${1 + Math.min(1, m * 2.5) * .5})`; if (z) z.textContent = fmt(s); if (!l) { rec && rec.stop(); } else if (s > 420) $('#rl-ok').click(); }); } catch (e) { return micErr(e); }
    if (!box(`<h4>${esc(t('sbLis'))}</h4><div class="sub">${esc(t('sbLisN'))}</div><div class="rl"><i id="rl-i"></i>${icon('mic', 1)}</div><div class="rlt" id="rl-t" dir="ltr">0:00</div><button class="wknew" id="rl-ok">${esc(t('sbLisEnd'))}</button>`)) return rec.stop();
    $('#rl-ok').onclick = () => { const x = rec.stop(), c = Band.audio(), b = c.createBuffer(1, Math.max(1, x.length), rec.sr); let m = 0; for (let i = 0; i < x.length; i++) m = Math.max(m, Math.abs(x[i])); const g = m > .002 ? .8 / m : 1; for (let i = 0; i < x.length; i++) x[i] *= g; b.copyToChannel(x, 0); run(b, null); };
  };
}
function studioPut(s, b) { const w = workOf(s.vid) || {}; if (w.band) undoB = { vid: s.vid, b: w.band }; workSet(s, { band: b, st: w.st || 'doing' }, true); LS.set('stTab', 'play'); const h = '#/studio/' + encodeURIComponent(s.vid); if (location.hash === h) route(true); else location.hash = h; }

/* ---------- La chanson du téléphone, avec les accords qui suivent ---------- */
let OR = null; // { a: Audio, vid, url, … }
function origStop() { if (OR) { try { OR.a.pause(); } catch (e) {} } }
function origClose() { if (OR) { origStop(); URL.revokeObjectURL(OR.url); try { OR.src && OR.src.disconnect(); } catch (e) {} OR = null; } }
async function origOpen(vid) {
  if (OR && OR.vid === vid) return OR; origClose(); const f = await IDB.get('aud:' + vid); if (!f) return null;
  const a = new Audio(), url = URL.createObjectURL(f); a.src = url; a.preservesPitch = a.webkitPreservesPitch = true; a.setAttribute('playsinline', ''); OR = { a, vid, url }; return OR;
}
// voix au centre du mélange stéréo : on garde les côtés et les graves
function origVoice(on) {
  if (!OR) return; const c = Band.audio();
  if (!OR.src) { if (!on) return; OR.src = c.createMediaElementSource(OR.a); OR.dry = c.createGain(); OR.wet = c.createGain(); OR.src.connect(OR.dry); OR.dry.connect(c.destination); const sp = c.createChannelSplitter(2), inv = c.createGain(), sum = c.createGain(), lp = c.createBiquadFilter(); inv.gain.value = -1; lp.type = 'lowpass'; lp.frequency.value = 160; OR.src.connect(sp); sp.connect(sum, 0); sp.connect(inv, 1); inv.connect(sum); sum.connect(OR.wet); OR.src.connect(lp); lp.connect(OR.wet); OR.wet.connect(c.destination); }
  OR.dry.gain.value = on ? 0 : 1; OR.wet.gain.value = on ? 1 : 0; OR.v = on;
}

/* ---------- Le studio ---------- */
let ST = null; // état de l'écran : { vid, sel, rate, up, src, rec }
addEventListener('hashchange', () => { if (ST && location.hash.indexOf('#/studio/') !== 0) { Band.stop(); origClose(); if (ST.rec) { ST.rec.stop(); } Ear.close(); cancelAnimationFrame(ST.raf); ST = null; document.body.classList.remove('instudio'); } });
function vStudio(vid) {
  const v = $('#view'), W = () => workOf(vid) || {}, w0 = W(); if (!w0.band) { location.replace('#/work/' + encodeURIComponent(vid)); return; }
  if (ST) { cancelAnimationFrame(ST.raf); if (ST.vid !== vid) { Band.stop(); origClose(); } }
  const keep = ST && ST.vid === vid ? ST : { vid, sel: null, rate: 1, up: 0, src: 'band' }; ST = keep; Band.stop(); origStop(); document.body.classList.add('instudio');
  const song = w0.tr, B = () => W().band, save = (p, q) => { const b = Object.assign({}, B(), p); if ('secs' in p) delete b.bt; workSet(song, { band: b }, true); if (Band.S.on && Band.S.band) { Object.assign(Band.S.band, b); Band.mix(b); if (!q) restart(); } };
  const step = k => { const b = B(); if (!(b.ok || {})[k]) { save({ ok: Object.assign({}, b.ok, { [k]: 1 }) }, true); if (tab() === 'ch') draw(); } };
  const tab = () => LS.get('stTab', 'play'), ins = inst3();
  const T = [['play', 'tbPlay', 'play_circle'], ['ch', 'tbCh', 'school'], ['ed', 'tbEd', 'tune'], ['tk', 'tbTk', 'mic']];
  let playing = false;
  /* --- jouer --- */
  const opts = () => ({ sel: ST.sel == null ? null : { s: ST.sel }, rate: ST.up ? Math.min(ST.rate, .6) : ST.rate, up: ST.up ? 1 : 0 });
  const useOrig = () => ST.src === 'orig' && B().bt && OR && !ST.pair;
  async function start(at) {
    if (P.playing) quiet(); ST.cur = -1;
    if (useOrig()) { Band.stop(); const bt = B().bt, gi = at != null ? at : ST.sel != null ? secStart(ST.sel) : 0; OR.a.playbackRate = ST.rate; if (at != null || OR.a.ended || ST.sel != null || OR.a.currentTime < bt[0] - 1) OR.a.currentTime = Math.max(0, (bt[gi] || 0) - .05); try { await OR.a.play(); } catch (e) { return; } playing = true; paint(); return; }
    origStop(); playing = true; ST.wait = true; paint();
    try { const r = await Band.play(Object.assign({}, B()), Object.assign(opts(), { at })); if (r === false) return; } catch (e) { playing = false; ST.wait = false; paint(); return toast(t('sbErr')); }
    ST.wait = false; if (ST.rate <= .7 || ST.up) step(2); else if (ST.rate >= .95) step(3); paint();
  }
  const halt = () => { Band.stop(); origStop(); playing = false; ST.wait = false; ST.pair = null; if (ST.play) { try { ST.play.s.stop(); } catch (e) {} ST.play = null; } paint(); mark(-1); if (tab() === 'tk') drawTk(); };
  let rt; const restart = () => { clearTimeout(rt); if (playing && !ST.rec && !useOrig()) rt = setTimeout(() => { if (playing && ST && !ST.pair) start(ST.cur > 0 ? ST.cur : null); }, 350); };
  const secStart = i => B().secs.slice(0, i).reduce((n, s) => n + s.b.length, 0);
  const barAt = gi => { let g = 0; if (gi < 0) return null; for (const [si, s] of B().secs.entries()) { if (gi < g + s.b.length) return { si, bi: gi - g, x: s.b[gi - g] }; g += s.b.length; } return null; };
  const total = () => B().secs.reduce((n, s) => n + s.b.length, 0);
  function mark(gi, part) {
    v.querySelectorAll('.bx.on').forEach(x => x.classList.remove('on')); if (gi < 0) return; const e = v.querySelector(`.bx[data-gi="${gi}"]`); if (e) { e.classList.add('on'); const r = e.getBoundingClientRect(); if (r.bottom > innerHeight - 230 || r.top < 210) window.scrollTo({ top: scrollY + r.top - innerHeight * .45, behavior: 'smooth' }); }
  }
  function big(cur, nxt) { const a = $('#now-c'), n = $('#now-n'); if (!a) return; const b = B(); if (ST.shown !== cur + '>' + nxt) { ST.shown = cur + '>' + nxt; const x = shown(b, cur); a.innerHTML = x ? `<b dir="ltr">${esc(cname(b, cur))}</b>${diagram(x, ins)}` : ''; const y = nxt && shown(b, nxt); n.innerHTML = y ? `<small>${esc(t('sbNext'))}</small><b dir="ltr">${esc(cname(b, nxt))}</b>${ins === 'bass' ? '' : diagram(y, ins)}` : ''; } }
  function loop() {
    if (!ST || ST.vid !== vid) return; ST.raf = requestAnimationFrame(loop); if (!playing) return; let gi = -1, part = 0, beat = null;
    if (useOrig()) { const a = OR.a, bt = B().bt, n = a.currentTime; if (a.ended) { playing = false; paint(); return mark(-1); } while (gi + 1 < bt.length && bt[gi + 1] <= n + .03) gi++; if (ST.sel != null) { const e = secStart(ST.sel) + B().secs[ST.sel].b.length, end = bt[e] || a.duration; if (n >= end - .02) { a.currentTime = Math.max(0, bt[secStart(ST.sel)] - .02); if (ST.up && ST.rate < 1) { ST.rate = Math.min(1, ST.rate + .1); a.playbackRate = ST.rate; paint(); } } } if (gi >= 0) { const L = (bt[gi + 1] || n + 2) - bt[gi], x = barAt(gi); part = x ? Math.min(x.x.split(' ').length - 1, Math.floor((n - bt[gi]) / L * x.x.split(' ').length)) : 0; } }
    else { const c = Band.now(); if (!c) return; if (c.count) { const e = $('#cnt'); if (e && ST.cn !== c.t) { ST.cn = c.t; e.textContent = c.count; e.hidden = false; } return; } const e = $('#cnt'); if (e && !e.hidden) e.hidden = true; gi = c.gi; part = c.part; beat = c.beat; if (c.rate !== ST.lr) { ST.lr = c.rate; const z = $('#tr-r'); if (z) z.textContent = Math.round(B().tp * c.rate); if (c.rate >= .95 && ST.up) step(3); } if (ST.pair) { const L = ST.pair[c.bar % 2], N = ST.pair[(c.bar + 1) % 2]; return big(L, N); } }
    const d = v.querySelectorAll('.bt i'); if (d.length && beat != null) d.forEach((x, i) => x.classList.toggle('on', i === beat));
    if (gi !== ST.cur || part !== ST.part) { ST.cur = gi; ST.part = part; mark(gi, part); const x = barAt(gi); if (x) { const cs = x.x.split(' '); let nx = cs[part + 1]; if (!nx) { const y = barAt(ST.sel != null && gi + 1 >= secStart(ST.sel) + B().secs[ST.sel].b.length ? secStart(ST.sel) : (gi + 1) % total()); nx = y ? y.x.split(' ')[0] : ''; } big(cs[part], nx); } }
  }
  function paint() {
    const p = $('#tr-p'); if (!p) return; p.innerHTML = ST.wait ? '<span class="spin"></span>' : icon(playing ? 'stop' : 'play_arrow', 1); p.classList.toggle('on', playing); $('#tr-r').textContent = Math.round(B().tp * ST.rate); const e = $('#cnt'); if (e && !playing) e.hidden = true;
    v.querySelectorAll('[data-rt]').forEach(x => x.classList.toggle('on', Math.abs(+x.dataset.rt - ST.rate) < .01 && !ST.up)); const u = $('#sb-up'); if (u) u.classList.toggle('on', !!ST.up); $('#tr-m').classList.toggle('on', !!ST.rec);
  }
  /* --- écrans --- */
  const bars = ed => { let g = 0; const b = B(); return b.secs.map((s, si) => `<div class="sbs${ST.sel === si && !ed ? ' sel' : ''}"><div class="sbh">${ed ? `<button class="sbn" data-sec="${si}"><b>${esc(s.n)}</b><small>× ${s.r || 1} · ${esc(t('sbE' + (s.e == null ? 1 : s.e)))}</small>${icon('more_horiz')}</button>` : `<b>${esc(s.n)}</b>${s.r > 1 ? `<small>× ${s.r}</small>` : ''}<button class="chip sm${ST.sel === si ? ' on' : ''}" data-ls="${si}">${icon('repeat')}${esc(t('loop'))}</button>`}</div><div class="bxs" dir="ltr">${s.b.map((x, bi) => `<button class="bx" ${ed ? `data-eb="${si}:${bi}"` : `data-gi="${g}"`} data-g="${g++}">${x.split(' ').map(c => `<b>${esc(cname(b, c))}</b>`).join('')}</button>`).join('')}${ed ? `<button class="bx plus" data-ab="${si}" aria-label="+">${icon('add')}</button>` : ''}</div></div>`).join(''); };
  const mixer = b => `<div class="mx">${Band.CH.map(k => { const m = (b.mix || {})[k], val = m == null ? (k === 'click' ? 0 : 1) : m, st = Band.style(b.st), has = k === 'drums' || k === 'click' || (k === 'bass' ? st.ba : k === 'keys' ? st.k : st.g); return has ? `<div class="mxr"><button class="mxb${val ? ' on' : ''}" data-mx="${k}">${icon(val ? 'volume_up' : 'volume_off')}</button><span>${esc(t(k))}</span><input type="range" min="0" max="1.5" step=".05" value="${val}" data-vol="${k}" aria-label="${esc(t(k))}"></div>` : ''; }).join('')}</div>`;
  const mine = () => ({ guitar: 'guitar', bass: 'bass', piano: 'keys', drums: 'drums', oud: 'guitar', darbuka: 'drums' })[curInstr()];
  const uniq = () => { const m = new Map(); B().secs.forEach(s => s.b.forEach(x => x.split(' ').forEach(c => m.set(c, (m.get(c) || 0) + (s.r || 1))))); return [...m].map(([c, w]) => ({ n: c, c: Ch.parse(c), w })).filter(x => x.c); };
  function drawPlay() {
    const b = B(), k = bandKey(b), me = mine(), f = b.secs[0].b[0].split(' ')[0];
    $('#sbx').innerHTML = `${b.bt ? `<div class="seg2" id="srcs" hidden><button data-src="orig" class="${ST.src === 'orig' ? 'on' : ''}">${esc(t('sbOrigF'))}</button><button data-src="band" class="${ST.src !== 'orig' ? 'on' : ''}">${esc(t('sbBandF'))}</button></div><button class="chip voc" id="voc" hidden>${icon('mic_off')}${esc(t('sbVoc'))}</button>` : ''}
      <div class="now"><div class="nwc" id="now-c"></div><div class="nn" id="now-n"></div><span class="cnt3" id="cnt" hidden></span></div><div class="bt">${'<i></i>'.repeat(Band.style(b.st).b)}</div>${b.cp && ins === 'guitar' ? `<p class="cpn">${esc(t('sbCapoOn', b.cp))}</p>` : ''}
      <div class="wki-l"><span>${esc(t('sbSpeed'))}</span><div class="chips spd" dir="ltr">${[.5, .6, .75, .9, 1].map(r => `<button class="chip" data-rt="${r}">${Math.round(r * 100)} %</button>`).join('')}</div></div><button class="tog" id="sb-up"><span><b>${esc(t('sbUp'))}</b><small>${esc(t('sbUpS'))}</small></span><i class="sw"></i></button>
      ${bars()}<h2 class="sec">${esc(t('sbMix'))}</h2>${me ? `<button class="tog${(b.mix || {})[me] === 0 ? ' on' : ''}" id="sb-me"><span><b>${esc(t('sbMe'))} : ${esc(t(me))}</b><small>${esc(t('sbMeS'))}</small></span><i class="sw"></i></button>` : ''}${mixer(b)}
      <div class="wki-l tr2"><span>${esc(t('sbTr'))}</span><div class="stp"><button data-tr="-1">${icon('remove')}</button><b>${esc(Ch.keyName(k, b.tr || 0, dore(), t('maj'), t('min')))}</b><button data-tr="1">${icon('add')}</button></div></div><button class="wkrow2" id="sb-exp">${icon('download')}<span>${esc(t('sbExp'))}</span></button>`;
    ST.shown = ''; const bx = barAt(ST.sel != null ? secStart(ST.sel) : 0).x.split(' '); big(bx[0], bx[1] || (barAt((ST.sel != null ? secStart(ST.sel) : 0) + 1) || { x: '' }).x.split(' ')[0]);
    if (b.bt) origOpen(vid).then(o => { if (o && $('#srcs')) { $('#srcs').hidden = false; $('#voc').hidden = ST.src !== 'orig'; $('#voc').classList.toggle('on', !!o.v); } else if (!o) ST.src = 'band'; });
  }
  function drawCh() {
    const b = B(), U = uniq(), k = showKey(b), ok = b.ok || {}, cap = ins === 'guitar' ? Ch.capo(U.map(x => ({ c: shown(b, x.n, true), w: x.w }))) : 0, st = Band.style(b.st), tr = new Map();
    const seq = b.secs.flatMap(s => s.b.flatMap(x => x.split(' '))); seq.forEach((c, i) => { const n = seq[i + 1]; if (n && n !== c && cname(b, n) !== cname(b, c)) { const q = [c, n].sort().join('>'); tr.set(q, (tr.get(q) || 0) + 1); } });
    const hard = c => { const x = shown(b, c); if (ins !== 'guitar' || !x) return 0; const f = Ch.guitar(x)[0] || []; return f.includes(0) ? 0 : 2; }, pairs = [...tr].map(([q, n]) => [q.split('>'), n + hard(q.split('>')[0]) + hard(q.split('>')[1])]).sort((x, y) => y[1] - x[1]).slice(0, 3).map(x => x[0]);
    const sk = st.sc === 'blues' ? 'blues' : k.m ? 'pmin' : 'pmaj', scs = [...new Set([sk, k.m ? 'pmin' : 'pmaj', k.m ? 'min' : 'maj'])], sc = scs.includes(ST.sc) ? ST.sc : scs[0], pc = new Set(Ch.SC[sc].map(i => (k.r + i) % 12)), nn = p => Ch.note(p, Ch.flatKey(k), dore());
    $('#sbx').innerHTML = `<h2 class="sec">${esc(t('sbPlan'))}</h2><div class="pln">${[1, 2, 3, 4].map(i => `<button data-pl="${i}" class="${ok[i] ? 'ok' : ''}"><i>${ok[i] ? icon('check') : i}</i><span>${esc(t('p' + i))}</span>${icon('chevron_right')}</button>`).join('')}</div>
      <h2 class="sec">${esc(t('wkCh'))}</h2><div class="cho"><button class="chip${dore() ? ' on' : ''}" id="ch-do">${esc(t('sbSolf'))}</button><button class="chip${b.easy ? ' on' : ''}" id="ch-ez">${esc(t('sbEasy'))}</button>${ins === 'guitar' && (cap || b.cp) ? `<button class="chip${b.cp ? ' on' : ''}" id="ch-cp" data-c="${b.cp ? 0 : cap}">${esc(t('sbCapoT', b.cp || cap))}</button>` : ''}</div><p class="wke">${esc(t('sbTouch'))}</p>
      <div class="chg ${ins}">${[...new Map(U.map(x => [cname(b, x.n), x])).values()].map(x => { const c = shown(b, x.n); return `<button class="chc" data-pv="${esc(x.n)}"><b dir="ltr">${esc(cname(b, x.n))}</b>${diagram(c, ins)}<small dir="ltr">${Ch.notes(c).map(nn).join(' ')}</small></button>`; }).join('')}</div>
      ${pairs.length ? `<h2 class="sec">${esc(t('sbSwitch'))}</h2><p class="wke">${esc(t('sbSwitchS'))}</p><div class="cho">${pairs.map((p, i) => `<button class="chip pr" data-pr="${i}">${icon('play_arrow', 1)}<bdi dir="ltr">${esc(cname(b, p[0]))} ↔ ${esc(cname(b, p[1]))}</bdi></button>`).join('')}</div><div class="now sm" id="prn" hidden><div class="nwc" id="now-c"></div><div class="nn" id="now-n"></div><span class="cnt3" id="cnt" hidden></span></div>` : ''}
      <h2 class="sec">${esc(t('sbScale'))}</h2><div class="cho">${scs.map(s => `<button class="chip${s === sc ? ' on' : ''}" data-sc="${s}">${esc(t('sc_' + s))}</button>`).join('')}</div><p class="wke"><b dir="ltr">${esc(nn(k.r))}</b> · <bdi dir="ltr">${[...Ch.SC[sc]].map(i => nn((k.r + i) % 12)).join('  ')}</bdi></p><div class="nk" dir="ltr">${ins === 'piano' ? Ch.svgPiano(pc, k.r) : Ch.svgNeck(pc, k.r, ins === 'bass' ? [40, 45, 50, 55] : Ch.TUN, 0, 12, nn)}</div>
      <div class="two"><button class="wkrow2" id="sb-tun">${icon('graphic_eq')}<span>${esc(t('sbTun'))}</span></button><button class="wkrow2" id="sb-mel">${icon('music_note')}<span>${esc(t('sbMel'))}</span></button></div>`;
    ST.pairs = pairs;
  }
  function drawEd() {
    const b = B(), k = bandKey(b);
    $('#sbx').innerHTML = `${isOwn(vid) ? `<label class="wkn"><span>${esc(t('sbName'))}</span><input id="ed-n" maxlength="80" dir="auto" value="${esc(song.title)}"></label>` : ''}<div class="wki-l"><span>${esc(t('sbStyle'))}</span><div class="stg">${Band.ST.map(s => `<button data-sy="${s.id}" class="${s.id === b.st ? 'on' : ''}">${esc(stName(s.id))}</button>`).join('')}</div></div>
      <div class="edt"><div><span>${esc(t('sbTempo'))}</span><div class="stp"><button data-tp="-2">${icon('remove')}</button><b id="ed-tp">${b.tp}</b><button data-tp="2">${icon('add')}</button></div></div><button class="tapb" id="ed-tap">${icon('touch_app')}<span>${esc(t('sbTap'))}</span></button></div>
      <div class="edt"><div><span>${esc(t('sbKey'))}</span><div class="stp"><button data-tr="-1">${icon('remove')}</button><b>${esc(Ch.keyName(k, b.tr || 0, dore(), t('maj'), t('min')))}</b><button data-tr="1">${icon('add')}</button></div></div></div>
      <h2 class="sec">${esc(t('sbSecs'))}</h2>${bars(true)}<button class="wknew gh" id="ed-add">${icon('add')}<span>${esc(t('sbAdd'))}</span></button><div class="two"><button class="wkrow2" id="ed-rep">${icon('grid_view')}<span>${esc(t('sbLib'))}</span></button>${undoB && undoB.vid === vid ? `<button class="wkrow2" id="ed-un">${icon('undo')}<span>${esc(t('sbUndo'))}</span></button>` : ''}</div>`;
    const n = $('#ed-n'); if (n) n.onchange = () => { song.title = n.value.trim() || t('sbT'); workSet(song, { tr: Object.assign({}, song) }, true); $('#sb-t').textContent = song.title; };
  }
  async function drawTk() {
    const L = await IDB.get('takes:' + vid) || []; if (!ST || tab() !== 'tk' || !$('#sbx')) return; const lat = LS.get('recLat', 0), vm = LS.get('recVol', 1);
    $('#sbx').innerHTML = `<button class="wknew rc${ST.rec ? ' on' : ''}" id="tk-r">${icon(ST.rec ? 'stop' : 'mic', 1)}<span>${esc(t(ST.rec ? 'sbRecOn' : 'sbRec'))}</span></button><p class="wke cen">${esc(t('sbRecS'))}</p>` +
      (L.length ? L.map((x, i) => `<div class="wkr wkrow"><button class="wkm" data-tk="${i}"><span class="wki">${icon(ST.play && ST.play.i === x.ts ? 'stop' : 'play_arrow', 1)}</span><span class="lb"><b>${esc(t('sbTk', x.n))}</b><small dir="ltr">${new Date(x.ts).toLocaleDateString(S.lang)} · ${fmt(x.d)} · ♩ ${Math.round(x.tp * x.rate)}</small></span></button><button class="ibtn" data-td="${i}" aria-label="x">${icon('delete')}</button></div>`).join('') + `<div class="mx"><div class="mxr"><span class="lw">${esc(t('sbVolMe'))}</span><input type="range" min="0" max="3" step=".1" value="${vm}" id="tk-v"></div><div class="mxr"><span class="lw">${esc(t('sbLat'))}</span><input type="range" min="-200" max="300" step="5" value="${lat}" id="tk-l"><small id="tk-lv" dir="ltr">${lat} ms</small></div></div><p class="wke">${esc(t('sbLatS'))}</p>` : `<div class="soon">${icon('mic')}<span>${esc(t('sbTkE'))}</span></div>`);
    if (L.length) { $('#tk-v').onchange = e => { LS.set('recVol', +e.target.value); if (ST.play) ST.play.g.gain.value = +e.target.value; }; $('#tk-l').oninput = e => { $('#tk-lv').textContent = e.target.value + ' ms'; }; $('#tk-l').onchange = e => { LS.set('recLat', +e.target.value); if (ST.play) { const i = L.findIndex(x => x.ts === ST.play.i); halt(); playTake(i); } }; }
  }
  /* --- prises --- */
  async function rec() {
    if (ST.rec) return recEnd(); if (P.playing) quiet(); halt(); let r; try { r = await Ear.record(); } catch (e) { return micErr(e); } if (!ST) return r.stop(); ST.rec = r; ST.src = 'band'; const o = opts(); o.up = 0; o.rate = ST.rate; playing = true; paint();
    try { const ok = await Band.play(Object.assign({}, B()), o); if (!ok) throw 0; } catch (e) { r.stop(); ST.rec = null; halt(); return toast(t('sbErr')); } ST.recT = Band.S.t0; ST.recO = o; paint(); if (tab() === 'tk') drawTk(); clearTimeout(ST.rm); ST.rm = setTimeout(() => ST && ST.rec && recEnd(), 6 * 60e3);
  }
  async function recEnd() {
    clearTimeout(ST.rm); const r = ST.rec, x = r.stop(ST.recT), b = Object.assign({}, B()); ST.rec = null; halt(); if (x.length < r.sr) { if (tab() === 'tk') drawTk(); return; }
    const L = await IDB.get('takes:' + vid) || [], n = L.reduce((m, y) => Math.max(m, y.n), 0) + 1; b.mix = undefined; L.unshift({ n, ts: Date.now(), d: x.length / r.sr, rate: ST.recO.rate, tp: b.tp, sel: ST.recO.sel, band: b, wav: Band.toWav([x], r.sr) });
    // les 12 dernières prises de chaque morceau restent sur le téléphone
    if (await IDB.set('takes:' + vid, L.slice(0, 12))) toast(t('sbTkSaved')); else toast(t('errLoad')); step(4); LS.set('stTab', 'tk'); draw();
  }
  async function playTake(i) {
    const L = await IDB.get('takes:' + vid) || [], x = L[i]; if (!x) return; if (ST.play && ST.play.i === x.ts) return halt(); if (P.playing) quiet(); halt();
    let buf; try { buf = await Ear.decode(x.wav); if (!await Band.play(Object.assign({}, x.band, { mix: B().mix }), { sel: x.sel, rate: x.rate })) return; } catch (e) { return toast(t('sbErr')); }
    const c = Band.audio(), s = c.createBufferSource(), g = c.createGain(), d = LS.get('recLat', 0) / 1000 + (c.outputLatency || c.baseLatency || 0), at = Band.S.t0 - d; g.gain.value = LS.get('recVol', 1); s.buffer = buf; s.connect(g); g.connect(c.destination); s.start(Math.max(c.currentTime, at), Math.max(0, c.currentTime - at)); s.onended = () => { if (ST && ST.play && ST.play.s === s) { ST.play = null; halt(); } }; playing = true; ST.play = { s, g, i: x.ts }; paint(); drawTk();
  }
  async function exportWav() {
    if (IN_APP && typeof window.MixoApp.saveFile !== 'function') return toast(t('sbExpA')); toast(t('sbExpW')); let w; try { w = await Band.wav(B()); } catch (e) { return toast(t('sbErr')); } const n = (song.title || 'Mixo').replace(/[\\/:*?"<>|]+/g, ' ').trim() + '.wav';
    if (IN_APP) { const u = new Uint8Array(await w.arrayBuffer()), id = String(Date.now()); try { for (let i = 0; i < u.length; i += 393216) { let q = ''; const e = Math.min(u.length, i + 393216); for (let k = i; k < e; k += 32768) q += String.fromCharCode.apply(null, u.subarray(k, Math.min(e, k + 32768))); if (!window.MixoApp.saveFile(id, n, btoa(q), e >= u.length)) throw 0; } toast(t('sbExpD')); } catch (e) { toast(t('errLoad')); } return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(w); a.download = n; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60e3);
  }
  /* --- écrire un accord --- */
  function chordSheet(si, bi) {
    const s0 = B().secs[si], tr = B().tr || 0; let cs = s0.b[bi].split(' '), cur = 0; const k = bandKey(B()), kt = { r: (k.r + tr + 12) % 12, m: k.m }, un = c => Ch.name({ r: (c.r - tr + 24) % 12, q: c.q, b: c.b == null ? null : (c.b - tr + 24) % 12 }, 0, k), sh = c => Ch.parse(c) && shown({ tr }, c, true);
    const put = () => { const secs = B().secs.map(s => Object.assign({}, s, { b: s.b.slice() })); secs[si].b[bi] = cs.join(' '); save({ secs }); drawEd(); };
    const html = () => { const c = sh(cs[cur]); return `<h4>${esc(t('sbBar'))} ${bi + 1}</h4><div class="chp" dir="ltr">${cs.map((x, i) => `<button data-u="${i}" class="${i === cur ? 'on' : ''}">${esc(Ch.name(sh(x), 0, kt, dore()))}</button>`).join('')}<button class="two2" data-two="1">${icon(cs.length > 1 ? 'remove' : 'add')}</button></div><div class="sub-h">${esc(t('sbInKey'))}</div><div class="words" dir="ltr">${Ch.diatonic(kt).map(x => `<button class="word${Ch.name(c, 0, kt) === x ? ' on' : ''}" data-d="${x}">${esc(Ch.name(x, 0, kt, dore()))}</button>`).join('')}</div><div class="sub-h">${esc(t('sbRoot'))}</div><div class="words rt" dir="ltr">${[...Array(12).keys()].map(r => `<button class="word${c && c.r === r ? ' on' : ''}" data-r="${r}">${esc(Ch.note(r, Ch.flatKey(kt), dore()))}</button>`).join('')}</div><div class="sub-h">${esc(t('sbType'))}</div><div class="words" dir="ltr">${['', 'm', '7', 'm7', 'maj7', 'sus4', 'sus2', 'add9', '6', 'm6', '9', 'm9', 'maj9', '13', '5', 'dim', 'dim7', 'm7b5', 'aug', '7sus4', '7b9', '7#9'].map(q => `<button class="word${c && c.q === q ? ' on' : ''}" data-q="${q}">${esc(q || t('maj'))}</button>`).join('')}</div><button class="opt" data-del="1">${icon('delete')}<span class="lb">${esc(t('sbDelBar'))}</span></button>`; };
    sheet(html(), e => {
      const b = e.target.closest('button'); if (!b) return; const d = b.dataset, c = sh(cs[cur]) || { r: 0, q: '', b: null }; let n = null;
      if (d.u) cur = +d.u; else if (d.two) { if (cs.length > 1) { cs = [cs[0]]; cur = 0; } else { cs.push(cs[0]); cur = 1; } put(); } else if (d.d) n = Ch.parse(d.d); else if (d.r) n = { r: +d.r, q: c.q, b: null }; else if (d.q != null) n = { r: c.r, q: d.q, b: null };
      else if (d.del) { const secs = B().secs.map(s => Object.assign({}, s, { b: s.b.slice() })); if (secs[si].b.length > 1) secs[si].b.splice(bi, 1); else if (secs.length > 1) secs.splice(si, 1); ST.sel = null; save({ secs }); closeSheet(); return drawEd(); }
      if (n) { cs[cur] = un(n); put(); if (!playing) Band.preview(n, ins).catch(() => {}); } const y = $('#sheet').scrollTop; $('#sheet').innerHTML = '<div class="grab"></div>' + html(); $('#sheet').scrollTop = y;
    });
  }
  function secSheet(si) {
    const html = () => { const s = B().secs[si]; return `<label class="wkn"><span>${esc(t('sbName'))}</span><input id="sc-n" maxlength="30" dir="auto" value="${esc(s.n)}"></label><div class="mxr pad"><span class="lw">${esc(t('sbTimes'))}</span><div class="stp"><button data-x="-1">${icon('remove')}</button><b>× ${s.r || 1}</b><button data-x="1">${icon('add')}</button></div></div><div class="wks">${[0, 1, 2].map(e => `<button data-en="${e}" class="${(s.e == null ? 1 : s.e) === e ? 'on' : ''}">${esc(t('sbE' + e))}</button>`).join('')}</div><button class="opt" data-dup="1">${icon('content_copy')}<span class="lb">${esc(t('sbDup'))}</span></button>${B().secs.length > 1 ? `<button class="opt" data-del="1">${icon('delete')}<span class="lb">${esc(t('sbDel'))}</span></button>` : ''}`; };
    const upd = f => { const secs = B().secs.map(s => Object.assign({}, s, { b: s.b.slice() })); f(secs); ST.sel = null; save({ secs }); drawEd(); }, bindN = () => { $('#sc-n').onchange = e => upd(x => { x[si].n = e.target.value.trim() || 'A'; }); };
    sheet(html(), e => { const b = e.target.closest('button'); if (!b) return; const d = b.dataset; if (d.x) upd(x => { x[si].r = Math.max(1, Math.min(16, (x[si].r || 1) + +d.x)); }); else if (d.en) upd(x => { x[si].e = +d.en; }); else if (d.dup) { closeSheet(); return upd(x => x.splice(si + 1, 0, Object.assign({}, x[si], { b: x[si].b.slice() }))); } else if (d.del) { closeSheet(); return upd(x => x.splice(si, 1)); } $('#sheet').innerHTML = '<div class="grab"></div>' + html(); bindN(); }); bindN();
  }
  function draw() {
    const cur = tab();
    v.innerHTML = `<div class="pl-top art-top"><button class="ibtn" id="sb-b">${icon('arrow_back')}</button><div class="sbt"><b id="sb-t" dir="auto">${esc(song.title)}</b><small>${esc(stName(B().st))}${song.artist ? ' · ' + esc(song.artist) : ''}</small></div><a class="ibtn" href="#/work/${encodeURIComponent(vid)}" aria-label="${esc(t('book'))}">${icon('folder_open')}</a></div><div class="tbs">${T.map(([k, l, i]) => `<button data-tb="${k}" class="${cur === k ? 'on' : ''}">${icon(i)}<span>${esc(t(l))}</span></button>`).join('')}</div><div id="sbx"></div><div class="wkend stend"></div><div class="trb"><button class="trs" id="tr-t"><b id="tr-r"></b><small>BPM</small></button><button class="trp" id="tr-p"></button><button class="trs" id="tr-m" aria-label="${esc(t('sbRec'))}">${icon('fiber_manual_record', 1)}<small>REC</small></button></div>`;
    ({ play: drawPlay, ch: drawCh, ed: drawEd, tk: drawTk })[cur](); paint(); if (cur === 'play' && playing) { ST.cur = -2; }
    $('#sb-b').onclick = () => { if (history.length > 1) history.back(); else location.hash = '#/carnet'; }; $('#tr-p').onclick = () => { if (ST.rec) return recEnd(); if (playing) halt(); else start(); }; $('#tr-m').onclick = rec; $('#tr-t').onclick = () => { LS.set('stTab', 'ed'); draw(); window.scrollTo(0, 0); };
  }
  v.oninput = e => { if (e.target.dataset && e.target.dataset.vol) { const b = Object.assign({}, B()); b.mix = Object.assign({}, b.mix, { [e.target.dataset.vol]: +e.target.value }); if (Band.S.on) { Band.S.band.mix = b.mix; Band.mix(b); } } };
  v.onchange = e => { const k = e.target.dataset && e.target.dataset.vol; if (k) { save({ mix: Object.assign({}, B().mix, { [k]: +e.target.value }) }, true); drawPlay(); } };
  let taps = [];
  v.onclick = e => {
    if (!ST || location.hash.indexOf('#/studio/') !== 0) { v.onclick = v.oninput = v.onchange = null; return; }
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if (d.tb) { if (ST.pair) halt(); LS.set('stTab', d.tb); draw(); return window.scrollTo(0, 0); }
    if (d.src) { halt(); ST.src = d.src; return drawPlay(), paint(); } if (b.id === 'voc') { origVoice(!(OR && OR.v)); return b.classList.toggle('on', !!(OR && OR.v)); }
    if (d.rt) { ST.rate = +d.rt; ST.up = 0; if (useOrig()) OR.a.playbackRate = ST.rate; else if (Band.S.on && !ST.rec) { Band.S.rate = ST.rate; Band.S.up = 0; } return paint(); }
    if (b.id === 'sb-up') { ST.up = ST.up ? 0 : 1; if (ST.up) { ST.rate = Math.min(ST.rate, .6); if (useOrig()) OR.a.playbackRate = ST.rate; } if (Band.S.on && !ST.rec) { Band.S.up = ST.up; Band.S.rate = ST.rate; } return paint(); }
    if (d.ls) { const i = +d.ls; ST.sel = ST.sel === i ? null : i; const was = playing; drawPlay(); paint(); if (was && !ST.rec) start(); return; }
    if (d.gi) { if (ST.rec) return; const g = +d.gi; if (ST.sel != null && (g < secStart(ST.sel) || g >= secStart(ST.sel) + B().secs[ST.sel].b.length)) { ST.sel = null; drawPlay(); } return start(g); }
    if (d.mx) { const m = B().mix || {}, val = m[d.mx] == null ? (d.mx === 'click' ? 0 : 1) : m[d.mx]; save({ mix: Object.assign({}, m, { [d.mx]: val ? 0 : 1 }) }, true); return keepY(drawPlay); }
    if (b.id === 'sb-me') { const k = mine(), m = B().mix || {}; save({ mix: Object.assign({}, m, { [k]: m[k] === 0 ? 1 : 0 }) }, true); return keepY(drawPlay); }
    if (d.tr) { let n = (B().tr || 0) + +d.tr; if (n > 6) n -= 12; if (n < -5) n += 12; if (ST.src === 'orig') { halt(); ST.src = 'band'; } save({ tr: n }); return keepY(tab() === 'ed' ? drawEd : drawPlay); }
    if (b.id === 'sb-exp') return exportWav(); if (b.id === 'sb-tun') return tuner(); if (b.id === 'sb-mel') return melody(song);
    if (d.pl) { const i = +d.pl; if (i === 1) { const L = uniq(); step(1); L.slice(0, 8).forEach((x, k) => setTimeout(() => { if (ST && !playing) { Band.preview(shown(B(), x.n, true), ins).catch(() => {}); const y = [...v.querySelectorAll('.chc')].find(z => z.dataset.pv === x.n); if (y) { y.classList.add('hitn'); setTimeout(() => y.classList.remove('hitn'), 1200); } } }, k * 1500)); return; } if (i === 4) { LS.set('stTab', 'tk'); draw(); return window.scrollTo(0, 0); } ST.up = 0; ST.rate = i === 2 ? .6 : 1; LS.set('stTab', 'play'); draw(); window.scrollTo(0, 0); return start(); }
    if (b.id === 'ch-do') { LS.set('solf', !dore()); return keepY(drawCh); } if (b.id === 'ch-ez') { save({ easy: B().easy ? 0 : 1 }, true); return keepY(drawCh); } if (b.id === 'ch-cp') { save({ cp: +d.c }, true); return keepY(drawCh); }
    if (d.pv) { step(1); return Band.preview(shown(B(), d.pv, true), ins).catch(() => toast(t('sbErr'))); } if (d.sc) { ST.sc = d.sc; return keepY(drawCh); }
    if (d.pr) { const p = ST.pairs[+d.pr], same = ST.pair && ST.pair.join() === p.join(); halt(); if (same) { $('#prn').hidden = true; return; } ST.pair = p; ST.shown = ''; $('#prn').hidden = false; playing = true; paint(); const x = Object.assign({}, B(), { secs: [{ n: '', r: 1, e: 0, b: p }] }); if (P.playing) quiet(); return Band.play(x, { rate: .5, up: 2 }).catch(() => { halt(); toast(t('sbErr')); }); }
    if (d.sy) { const s = Band.style(d.sy), o = Band.style(B().st), std = B().tp === o.t; save({ st: d.sy, tp: std ? s.t : B().tp }); if (!playing) start(); return keepY(drawEd), $('.sbt small').textContent = stName(d.sy) + (song.artist ? ' · ' + song.artist : ''); }
    if (d.tp) { save({ tp: Math.max(40, Math.min(240, B().tp + +d.tp)) }, true); $('#ed-tp').textContent = B().tp; return paint(); }
    if (b.id === 'ed-tap') { const n = performance.now(); taps = taps.filter(x => n - x < 5000); if (taps.length && n - taps[taps.length - 1] > 2000) taps = []; taps.push(n); b.classList.remove('hitn'); void b.offsetWidth; b.classList.add('hitn'); if (taps.length >= 4) { save({ tp: Math.max(40, Math.min(240, Math.round(60000 * (taps.length - 1) / (n - taps[0])))) }, true); $('#ed-tp').textContent = B().tp; paint(); } return; }
    if (d.eb) { const [x, y] = d.eb.split(':'); return chordSheet(+x, +y); } if (d.ab) { const secs = B().secs.map(s => Object.assign({}, s, { b: s.b.slice() })), z = secs[+d.ab]; if (z.b.length < 64) z.b.push(z.b[z.b.length - 1]); save({ secs }); keepY(drawEd); return chordSheet(+d.ab, z.b.length - 1); } if (d.sec) return secSheet(+d.sec);
    if (b.id === 'ed-add') { const secs = B().secs.slice(), l = secs[secs.length - 1]; secs.push({ n: String.fromCharCode(65 + secs.length % 26), r: 1, e: 1, b: l.b.slice(0, 4) }); save({ secs }); return keepY(drawEd); } if (b.id === 'ed-rep') return studioStart(song); if (b.id === 'ed-un') { const o = undoB.b; undoB = { vid, b: B() }; workSet(song, { band: o }, true); toast(t('sbUndone')); halt(); return drawEd(); }
    if (b.id === 'tk-r') return rec(); if (d.tk) return playTake(+d.tk); if (d.td) { const i = +d.td; return sheet(`<h4>${esc(t('sbDl'))} ?</h4><button class="opt" data-k="y">${icon('delete')}<span class="lb">${esc(t('sbDl'))}</span></button><button class="opt" data-k="n">${icon('close')}<span class="lb">${esc(t('wkRmN'))}</span></button>`, async z => { const k = z.target.closest('[data-k]'); if (!k) return; closeSheet(); if (k.dataset.k === 'y') { const L = await IDB.get('takes:' + vid) || []; L.splice(i, 1); await IDB.set('takes:' + vid, L); drawTk(); } }); }
  };
  const keepY = f => { const y = scrollY; f(); paint(); window.scrollTo(0, y); };
  draw(); loop();
}

/* ---------- Accordeur, mélodie ---------- */
async function tuner() {
  Band.stop(); origStop(); const bass = inst3() === 'bass'; let ring = new Float32Array(4096), sm = [], c;
  sheet(`<h4>${esc(t('sbTun'))}</h4><div class="tun"><b id="tn-n" dir="ltr">–</b><div class="tng" dir="ltr"><i id="tn-i"></i><u></u></div><span id="tn-t">${esc(t('tnPlay'))}</span></div><div class="tns" dir="ltr">${(bass ? ['E', 'A', 'D', 'G'] : ['E', 'A', 'D', 'G', 'B', 'E']).map(n => `<span>${esc(dore() ? Ch.name(n, 0, null, true) : n)}</span>`).join('')}</div>`);
  try { c = await Ear.open(x => {
    const n = $('#tn-n'); if (!n) return Ear.close(); const r = new Float32Array(ring.length); r.set(ring.subarray(x.length)); r.set(x, ring.length - x.length); ring = r; const p = Ear.pitch(ring, c ? c.sampleRate : 48000); if (!p) return;
    sm.push(p); if (sm.length > 5) sm.shift(); const s = sm.slice().sort((a, b) => a.f - b.f)[sm.length >> 1]; n.textContent = Ch.note(s.n, false, dore()); $('#tn-i').style.left = 50 + Math.max(-50, Math.min(50, s.c)) + '%'; const ok = Math.abs(s.c) <= 5; n.classList.toggle('ok', ok); $('#tn-i').classList.toggle('ok', ok); $('#tn-t').textContent = t(ok ? 'tnOk' : s.c < 0 ? 'tnLow' : 'tnHi');
  }); } catch (e) { closeSheet(); return micErr(e); } if (!$('#tn-n')) Ear.close();
}
// notes jouées une par une → noms + tablature
function toTab(ns, tun) { let pos = 5; return ns.map(m => { let b = null; tun.forEach((o, i) => { const f = m - o; if (f >= 0 && f <= 17) { const k = (f === 0 ? .5 : Math.abs(f - pos)) + (f > 12 ? 2 : 0); if (!b || k < b.k) b = { s: i, f, k }; } }); if (b && b.f) pos = b.f * .6 + pos * .4; return b; }); }
const tabText = (T, n, names) => { const L = Array.from({ length: n }, (_, i) => names[i] + '|'); T.forEach(x => { const w = x ? String(x.f).length : 1; for (let i = 0; i < n; i++) L[i] += '-' + (x && x.s === i ? x.f : '-'.repeat(w)); }); return L.map(l => l + '-|').reverse().join('\n'); };
function notesOf(x, sr) {
  const out = [], H = Math.floor(sr * .023), W = 4096; let cur = null, n = 0, gap = 0; for (let i = 0; i + W <= x.length; i += H) { const p = Ear.pitch(x.subarray(i, i + W), sr); if (p && cur === p.n) { n++; gap = 0; if (n === 4) out.push(p.n); } else if (p) { if (cur == null || ++gap > 1) { cur = p.n; n = 1; gap = 0; } } else if (++gap > 2) { cur = null; n = 0; } } return out;
}
async function melody(song) {
  Band.stop(); origStop(); let r; try { r = await Ear.record((m, s) => { const l = $('#rl-i'); if (l) { l.style.transform = `scale(${1 + Math.min(1, m * 2.5) * .5})`; $('#rl-t').textContent = fmt(s); if (s > 90) $('#rl-ok').click(); } else r && r.stop(); }); } catch (e) { return micErr(e); }
  sheet(`<h4>${esc(t('sbMel'))}</h4><div class="sub">${esc(t('sbMelS'))}<br>${esc(t('sbMelN'))}</div><div class="rl"><i id="rl-i"></i>${icon('mic', 1)}</div><div class="rlt" id="rl-t" dir="ltr">0:00</div><button class="wknew" id="rl-ok">${esc(t('sbStop'))}</button>`);
  $('#rl-ok').onclick = () => {
    const ns = notesOf(r.stop(), r.sr).slice(0, 120), bass = inst3() === 'bass', tun = bass ? [28, 33, 38, 43] : Ch.TUN, nm = ns.map(n => Ch.note(n, false, dore())).join(' '), rows = []; for (let i = 0; i < ns.length; i += 12) rows.push(tabText(toTab(ns.slice(i, i + 12), tun), tun.length, bass ? 'EADG' : 'EADGBe'));
    const tx = inst3() === 'piano' ? nm : nm + '\n' + rows.join('\n\n'); $('#sheet').innerHTML = `<div class="grab"></div><h4>${esc(t('sbMel'))}</h4>` + (ns.length ? `<div class="sub" dir="ltr">${esc(nm)}</div>${inst3() === 'piano' ? '' : `<pre class="tab" dir="ltr">${esc(rows.join('\n\n'))}</pre>`}<button class="wknew" id="ml-k">${esc(t('sbMelK'))}</button>` : `<div class="sub">${esc(t('sbMelNo'))}</div>`);
    if (ns.length) $('#ml-k').onclick = () => { const w = workOf(song.vid) || {}; workSet(song, { mel: (w.mel || []).concat(tx).slice(-10) }, true); closeSheet(); toast(t('wkSaved')); };
  };
}

/* ---------- Dans le dossier du morceau et le carnet ---------- */
function studioCard(song) {
  const w = workOf(song.vid) || {}, b = w.band; if (!b) return `<button class="sbc new" id="wk-mk">${icon('piano')}<span><b>${esc(t('sbMk'))}</b><small>${esc(t('sbMkS'))}</small></span>${icon('chevron_right')}</button>`;
  const u = [...new Set(b.secs.flatMap(s => s.b.flatMap(x => x.split(' '))).map(c => cname(b, c)))], ok = b.ok || {};
  return `<a class="sbc" href="#/studio/${encodeURIComponent(song.vid)}"><span class="sbp">${icon('play_arrow', 1)}</span><span><b>${esc(t('sbMine'))}</b><small>${esc(stName(b.st))} · ♩ ${b.tp} · ${esc(Ch.keyName(bandKey(b), b.tr || 0, dore(), t('maj'), t('min')))}${b.cp ? ' · ' + esc(t('sbCapo')) + ' ' + b.cp : ''}</small><em dir="ltr">${u.slice(0, 7).map(c => `<i>${esc(c)}</i>`).join('')}</em></span><span class="prg" dir="ltr">${[1, 2, 3, 4].map(i => `<i class="${ok[i] ? 'on' : ''}"></i>`).join('')}</span></a>`;
}
const newCard = () => `<button class="sbc new" id="sb-new">${icon('add')}<span><b>${esc(t('sbNew'))}</b><small>${esc(t('sbNewS'))}</small></span>${icon('chevron_right')}</button>`;
