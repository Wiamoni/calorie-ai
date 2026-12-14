const $=s=>document.querySelector(s);
const $$=s=>[...document.querySelectorAll(s)];
const DB_NAME='calorie-ai-personal', STORE='entries';
let db, selectedProduct=null, toastTimer;
function openDB(){return new Promise((resolve,reject)=>{const req=indexedDB.open(DB_NAME,1);req.onupgradeneeded=()=>{const d=req.result;if(!d.objectStoreNames.contains(STORE))d.createObjectStore(STORE,{keyPath:'id'});};req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});}
function tx(mode='readonly'){return db.transaction(STORE,mode).objectStore(STORE);}
function allEntries(){return new Promise((resolve,reject)=>{const r=tx().getAll();r.onsuccess=()=>resolve(r.result||[]);r.onerror=()=>reject(r.error);});}
function putEntry(item){return new Promise((resolve,reject)=>{const r=tx('readwrite').put(item);r.onsuccess=resolve;r.onerror=()=>reject(r.error);});}
function deleteEntry(id){return new Promise((resolve,reject)=>{const r=tx('readwrite').delete(id);r.onsuccess=resolve;r.onerror=()=>reject(r.error);});}
function todayKey(){const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;}
function fmtDate(){return new Intl.DateTimeFormat('ru-RU',{weekday:'long',day:'numeric',month:'long'}).format(new Date());}
function num(v){return Number(v)||0;}
function showToast(t){const el=$('#toast');el.textContent=t;el.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove('show'),2300);}
function go(view){$$('.view').forEach(v=>v.classList.toggle('active',v.id===view));$$('.tab').forEach(t=>t.classList.toggle('active',t.dataset.tab===view));window.scrollTo({top:0,behavior:'smooth'});}
$$('.tab').forEach(b=>b.addEventListener('click',()=>go(b.dataset.tab)));
$$('[data-go]').forEach(b=>b.addEventListener('click',()=>go(b.dataset.go)));
$('#settingsButton').addEventListener('click',()=>go('profileView'));
$('#todayLabel').textContent=fmtDate();$('#diaryDate').textContent=fmtDate();
async function refresh(){
 const all=await allEntries(), today=all.filter(x=>x.date===todayKey());
 const totals=today.reduce((a,x)=>{a.kcal+=x.kcal;a.protein+=x.protein;a.fat+=x.fat;a.carbs+=x.carbs;return a;},{kcal:0,protein:0,fat:0,carbs:0});
 $('#homeCalories').textContent=Math.round(totals.kcal);$('#homeProtein').textContent=totals.protein.toFixed(1)+' г';$('#homeFat').textContent=totals.fat.toFixed(1)+' г';$('#homeCarbs').textContent=totals.carbs.toFixed(1)+' г';
 $('#diaryCalories').textContent=Math.round(totals.kcal)+' ккал';$('#statsCalories').textContent=Math.round(totals.kcal)+' ккал';$('#statsCount').textContent=today.length;
 const render=(items)=>items.length?items.sort((a,b)=>b.createdAt-a.createdAt).map(x=>`<div class="entry-item"><div class="entry-main"><b>${escapeHTML(x.name)}</b><small>${escapeHTML(x.meal)} · ${x.amount} г · ${new Date(x.createdAt).toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'})}</small></div><div class="entry-side"><b>${Math.round(x.kcal)} ккал</b><button data-delete="${x.id}">Удалить</button></div></div>`).join(''):'<div class="empty-state">Записей пока нет.</div>';
 $('#recentEntries').innerHTML=render(today.slice(0,4));$('#diaryEntries').innerHTML=render(today);
 $$('[data-delete]').forEach(b=>b.addEventListener('click',async()=>{await deleteEntry(b.dataset.delete);await refresh();showToast('Запись удалена');}));
}
function escapeHTML(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function openAdd(product){selectedProduct=product;$('#addTitle').textContent=product.name;$('#amountInput').value=100;$('#kcalInput').value=num(product.kcal).toFixed(1);$('#proteinInput').value=num(product.protein).toFixed(1);$('#fatInput').value=num(product.fat).toFixed(1);$('#carbsInput').value=num(product.carbs).toFixed(1);$('#addDialog').showModal();}
$('#addForm').addEventListener('submit',async e=>{if(e.submitter?.value==='cancel')return;e.preventDefault();const amount=num($('#amountInput').value);if(amount<=0){showToast('Укажи корректный вес');return;}const factor=amount/100;const entry={id:crypto.randomUUID(),name:selectedProduct.name,meal:$('#mealSelect').value,amount,kcal:num($('#kcalInput').value)*factor,protein:num($('#proteinInput').value)*factor,fat:num($('#fatInput').value)*factor,carbs:num($('#carbsInput').value)*factor,date:todayKey(),createdAt:Date.now()};await putEntry(entry);$('#addDialog').close();await refresh();showToast('Добавлено в дневник');go('diaryView');});
async function searchProducts(q){if(!q.trim())return;$('#searchResults').innerHTML='<div class="empty-state">Ищем в базе продуктов…</div>';try{const url='https://world.openfoodfacts.org/cgi/search.pl?search_terms='+encodeURIComponent(q)+'&search_simple=1&action=process&json=1&page_size=12&fields=code,product_name,brands,image_front_small_url,nutriments';const res=await fetch(url,{headers:{'Accept':'application/json'}});if(!res.ok)throw new Error('HTTP '+res.status);const data=await res.json();renderProducts(data.products||[]);}catch(e){$('#searchResults').innerHTML='<div class="empty-state">Не удалось подключиться к базе. Проверь интернет и попробуй ещё раз.</div>';}}
function productFrom(p){const n=p.nutriments||{};return{name:p.product_name||'Продукт без названия',kcal:n['energy-kcal_100g']??(num(n['energy-kj_100g'])/4.184),protein:n.proteins_100g,fat:n.fat_100g,carbs:n.carbohydrates_100g};}
function renderProducts(products){if(!products.length){$('#searchResults').innerHTML='<div class="empty-state">Ничего не найдено. Попробуй другое название или штрихкод.</div>';return;}$('#searchResults').innerHTML=products.map((p,i)=>{const x=productFrom(p);return `<div class="result-item"><img class="product-thumb" src="${p.image_front_small_url||''}" alt="" onerror="this.style.visibility='hidden'"><div class="product-info"><b>${escapeHTML(x.name)}</b><small>${escapeHTML(p.brands||'Производитель не указан')} · ${Math.round(num(x.kcal))} ккал / 100 г</small></div><button data-add-product="${i}">＋</button></div>`;}).join('');const map=products.map(productFrom);$$('[data-add-product]').forEach(b=>b.addEventListener('click',()=>openAdd(map[Number(b.dataset.addProduct)])));}
$('#searchButton').addEventListener('click',()=>searchProducts($('#productSearch').value));$('#productSearch').addEventListener('keydown',e=>{if(e.key==='Enter')searchProducts(e.target.value);});
async function searchBarcode(code){if(!/^\d{8,14}$/.test(code)){showToast('Проверь штрихкод');return;}$('#searchResults').innerHTML='<div class="empty-state">Ищем штрихкод…</div>';try{const r=await fetch(`https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json`);const d=await r.json();if(d.status!==1)throw new Error('not found');const p=d.product;renderProducts([p]);}catch(e){$('#searchResults').innerHTML='<div class="empty-state">Продукт по этому штрихкоду не найден.</div>';}}
$('#barcodeButton').addEventListener('click',()=>searchBarcode($('#barcodeInput').value.trim()));
$('#foodPhoto').addEventListener('change',e=>{const f=e.target.files?.[0];if(!f)return;if(!f.type.startsWith('image/')){showToast('Выбери изображение');return;}if(f.size>12*1024*1024){showToast('Файл больше 12 МБ');return;}const url=URL.createObjectURL(f);$('#photoPreview').src=url;$('#photoPreview').classList.remove('hidden');$('#scanStatus').textContent='Фото выбрано. Оно не отправлялось на сервер: AI-интеграция будет подключена после настройки защищённого backend.';});
$('#exportButton').addEventListener('click',async()=>{const data=await allEntries();const blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='calorie-ai-diary.json';a.click();URL.revokeObjectURL(url);showToast('Экспорт подготовлен');});
$('#clearButton').addEventListener('click',async()=>{if(!confirm('Удалить все записи дневника на этом устройстве? Это действие нельзя отменить.'))return;const items=await allEntries();for(const x of items)await deleteEntry(x.id);await refresh();showToast('Дневник очищен');});
$('#installHelpButton').addEventListener('click',()=>$('#installDialog').showModal());$('#closeInstall').addEventListener('click',()=>$('#installDialog').close());
if('serviceWorker'in navigator)window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(()=>{}));
(async()=>{try{db=await openDB();await refresh();}catch(e){showToast('Локальное хранилище недоступно');}})();

// ===== CALORIE AI: ВСТРОЕННЫЙ СПРАВОЧНИК =====
// Все значения ориентировочные, на 100 г съедобной части.

const BUILTIN_FOODS = [
  // Мясо и птица: сырые продукты
  ["Куриное филе, сырое",120,23,2.5,0,"Мясо"],
  ["Куриное бедро без кожи, сырое",121,19,4.7,0,"Мясо"],
  ["Куриная голень без кожи, сырая",115,19,4,0,"Мясо"],
  ["Куриные крылья, сырые",191,18,13,0,"Мясо"],
  ["Индейка, филе сырое",114,24,1.5,0,"Мясо"],
  ["Индейка, бедро сырое",144,20,7,0,"Мясо"],
  ["Говядина постная, сырая",158,21,8,0,"Мясо"],
  ["Говяжья вырезка, сырая",125,22,4,0,"Мясо"],
  ["Говяжий фарш, сырой",215,18,15,0,"Мясо"],
  ["Свинина, вырезка сырая",143,21,6,0,"Мясо"],
  ["Свинина, корейка сырая",180,20,11,0,"Мясо"],
  ["Свинина, окорок сырой",165,20,9,0,"Мясо"],
  ["Телятина, сырая",130,20,5,0,"Мясо"],
  ["Баранина, сырая",210,18,15,0,"Мясо"],
  ["Кролик, сырой",156,21,8,0,"Мясо"],
  ["Утка без кожи, сырая",135,19,6,0,"Мясо"],
  ["Куриная печень сырая",119,17,5,1,"Мясо"],
  ["Говяжья печень сырая",130,20,4,4,"Мясо"],

  // Мясо и птица: приготовленные
  ["Куриное филе, варёное",165,31,3.6,0,"Мясо"],
  ["Куриное филе, запечённое",165,31,3.6,0,"Мясо"],
  ["Индейка, приготовленная",150,29,3,0,"Мясо"],
  ["Говядина отварная",220,31,10,0,"Мясо"],
  ["Свинина запечённая",240,27,14,0,"Мясо"],
  ["Печень куриная приготовленная",167,25,6,1,"Мясо"],

  // Рыба и морепродукты
  ["Лосось сырой",208,20,13,0,"Рыба"],
  ["Форель сырая",148,20,7,0,"Рыба"],
  ["Горбуша сырая",140,20,6,0,"Рыба"],
  ["Треска сырая",82,18,0.7,0,"Рыба"],
  ["Минтай сырой",72,16,1,0,"Рыба"],
  ["Хек сырой",86,17,2,0,"Рыба"],
  ["Тунец сырой",132,29,1,0,"Рыба"],
  ["Скумбрия сырая",205,19,14,0,"Рыба"],
  ["Сельдь",158,18,9,0,"Рыба"],
  ["Креветки варёные",99,24,0.3,0,"Рыба"],
  ["Кальмар приготовленный",92,16,2,3,"Рыба"],
  ["Мидии приготовленные",172,24,4,7,"Рыба"],

  // Овощи
  ["Картофель сырой",77,2,0.1,17,"Овощи"],
  ["Картофель варёный",82,2,0.1,18,"Овощи"],
  ["Морковь сырая",41,0.9,0.2,9.6,"Овощи"],
  ["Морковь варёная",35,0.8,0.2,8.2,"Овощи"],
  ["Свёкла сырая",43,1.6,0.2,10,"Овощи"],
  ["Свёкла варёная",44,1.7,0.2,10,"Овощи"],
  ["Огурец",15,0.7,0.1,3.6,"Овощи"],
  ["Помидор",18,0.9,0.2,3.9,"Овощи"],
  ["Перец сладкий",31,1,0.3,6,"Овощи"],
  ["Капуста белокочанная",25,1.3,0.1,6,"Овощи"],
  ["Брокколи",34,2.8,0.4,7,"Овощи"],
  ["Цветная капуста",25,1.9,0.3,5,"Овощи"],
  ["Кабачок",17,1.2,0.3,3.1,"Овощи"],
  ["Баклажан",25,1,0.2,6,"Овощи"],
  ["Тыква",26,1,0.1,6.5,"Овощи"],
  ["Лук репчатый",40,1.1,0.1,9.3,"Овощи"],
  ["Чеснок",149,6.4,0.5,33,"Овощи"],
  ["Редис",16,0.7,0.1,3.4,"Овощи"],
  ["Шпинат",23,2.9,0.4,3.6,"Овощи"],
  ["Шампиньоны",22,3.1,0.3,3.3,"Овощи"],

  // Фрукты и ягоды
  ["Яблоко",52,0.3,0.2,14,"Фрукты"],
  ["Груша",57,0.4,0.1,15,"Фрукты"],
  ["Банан",89,1.1,0.3,23,"Фрукты"],
  ["Апельсин",47,0.9,0.1,12,"Фрукты"],
  ["Мандарин",53,0.8,0.3,13,"Фрукты"],
  ["Лимон",29,1.1,0.3,9,"Фрукты"],
  ["Виноград",69,0.7,0.2,18,"Фрукты"],
  ["Персик",39,0.9,0.3,10,"Фрукты"],
  ["Абрикос",48,1.4,0.4,11,"Фрукты"],
  ["Киви",61,1.1,0.5,15,"Фрукты"],
  ["Ананас",50,0.5,0.1,13,"Фрукты"],
  ["Манго",60,0.8,0.4,15,"Фрукты"],
  ["Клубника",32,0.7,0.3,7.7,"Фрукты"],
  ["Малина",52,1.2,0.7,12,"Фрукты"],
  ["Черника",57,0.7,0.3,14,"Фрукты"],
  ["Смородина чёрная",63,1.4,0.4,15,"Фрукты"],
  ["Арбуз",30,0.6,0.2,7.6,"Фрукты"],
  ["Дыня",34,0.8,0.2,8.2,"Фрукты"],
  ["Авокадо",160,2,15,9,"Фрукты"],

  // Крупы: сухие
  ["Рис белый, сухой",360,7,0.7,79,"Крупы"],
  ["Рис бурый, сухой",370,7.5,2.7,77,"Крупы"],
  ["Гречка, сухая",343,13,3.4,72,"Крупы"],
  ["Овсяные хлопья, сухие",370,13,7,62,"Крупы"],
  ["Пшено, сухое",378,11,4.2,73,"Крупы"],
  ["Перловка, сухая",352,9.3,1.1,74,"Крупы"],
  ["Ячневая крупа, сухая",324,10,1.3,71,"Крупы"],
  ["Булгур, сухой",342,12,1.3,76,"Крупы"],
  ["Кускус, сухой",376,13,0.6,77,"Крупы"],
  ["Манка, сухая",360,10,1,73,"Крупы"],
  ["Киноа, сухая",368,14,6,64,"Крупы"],
  ["Макароны сухие",350,12,1.5,72,"Крупы"],

  // Крупы: приготовленные
  ["Рис белый, варёный",130,2.7,0.3,28,"Крупы"],
  ["Рис бурый, варёный",123,2.7,1,26,"Крупы"],
  ["Гречка, варёная",110,4.2,1.1,21,"Крупы"],
  ["Овсянка на воде",71,2.5,1.5,12,"Крупы"],
  ["Пшено, варёное",119,3.5,1,23,"Крупы"],
  ["Перловка, варёная",123,2.3,0.4,28,"Крупы"],
  ["Булгур, варёный",83,3.1,0.2,19,"Крупы"],
  ["Макароны варёные",150,5.5,0.9,30,"Крупы"],

  // Бобовые
  ["Чечевица сухая",352,25,1.1,60,"Бобовые"],
  ["Чечевица варёная",116,9,0.4,20,"Бобовые"],
  ["Фасоль сухая",333,21,1.2,60,"Бобовые"],
  ["Фасоль варёная",127,8.7,0.5,23,"Бобовые"],
  ["Горох сухой",298,20,2,49,"Бобовые"],
  ["Горох варёный",118,8,0.4,21,"Бобовые"],
  ["Нут сухой",364,19,6,61,"Бобовые"],
  ["Нут варёный",164,9,2.6,27,"Бобовые"]
].map(([name,kcal,protein,fat,carbs,category]) =>
  ({name,kcal,protein,fat,carbs,category})
);

// Ищем во встроенном справочнике и Open Food Facts.
searchProducts = async function(q) {
  q = q.trim();
  if (!q) return;

  const local = BUILTIN_FOODS.filter(p =>
    p.name.toLowerCase().includes(q.toLowerCase()) ||
    p.category.toLowerCase().includes(q.toLowerCase())
  );

  const localHTML = local.map((p,i) => `
    <div class="result-item">
      <div class="product-info">
        <b>${escapeHTML(p.name)}</b>
        <small>${p.category} · ${p.kcal} ккал / 100 г</small>
      </div>
      <button data-local-add="${i}">＋</button>
    </div>
  `).join("");

  $('#searchResults').innerHTML =
    (localHTML || "") +
    '<div class="empty-state">Дополнительный поиск по внешней базе…</div>';

  const map = local;
  $$('[data-local-add]').forEach(b =>
    b.addEventListener('click', () =>
      openAdd(map[Number(b.dataset.localAdd)])
    )
  );

  try {
    const url =
      'https://world.openfoodfacts.org/cgi/search.pl?search_terms=' +
      encodeURIComponent(q) +
      '&search_simple=1&action=process&json=1&page_size=8&fields=code,product_name,brands,image_front_small_url,nutriments';

    const res = await fetch(url);
    if (!res.ok) throw new Error("Search failed");

    const data = await res.json();
    const external = (data.products || []).map(p => ({
      ...productFrom(p),
      category: "Внешняя база"
    }));

    const externalHTML = external.map((p,i) => `
      <div class="result-item">
        <div class="product-info">
          <b>${escapeHTML(p.name)}</b>
          <small>Open Food Facts · ${Math.round(num(p.kcal))} ккал / 100 г</small>
        </div>
        <button data-external-add="${i}">＋</button>
      </div>
    `).join("");

    $('#searchResults').innerHTML =
      (localHTML || '<div class="empty-state">Во встроенной базе ничего не найдено.</div>') +
      (externalHTML || '');

    $$('[data-local-add]').forEach(b =>
      b.addEventListener('click', () =>
        openAdd(local[Number(b.dataset.localAdd)])
      )
    );

    $$('[data-external-add]').forEach(b =>
      b.addEventListener('click', () =>
        openAdd(external[Number(b.dataset.externalAdd)])
      )
    );
  } catch(e) {
    // Встроенная база продолжает работать без интернета.
  }
};

// Ручной ввод КБЖУ без сохранения продукта в справочник.
const manualButton = document.createElement('button');
manualButton.type = 'button';
manualButton.textContent = '＋ Ввести продукт вручную';
manualButton.style.cssText =
  'width:100%;padding:14px;margin:12px 0;border-radius:14px;border:1px solid #777;background:transparent;color:inherit;font-weight:600;';

$('#searchResults').before(manualButton);

const manualDialog = document.createElement('dialog');
manualDialog.innerHTML = `
  <form id="manualFoodForm" method="dialog"
    style="padding:20px;max-width:360px;color:inherit">
    <h2>Свой продукт</h2>
    <p style="opacity:.7">Введи пищевую ценность на 100 г.</p>

    <label>Название</label>
    <input name="name" required maxlength="80"
      placeholder="Например, творог 5%" style="width:100%;padding:10px">

    <label>Вес, г</label>
    <input name="amount" type="number" min="1" max="5000"
      value="100" required style="width:100%;padding:10px">

    <label>Калории</label>
    <input name="kcal" type="number" min="0" max="1000" step="0.1"
      required style="width:100%;padding:10px">

    <label>Белки, г</label>
    <input name="protein" type="number" min="0" max="100" step="0.1"
      required style="width:100%;padding:10px">

    <label>Жиры, г</label>
    <input name="fat" type="number" min="0" max="100" step="0.1"
      required style="width:100%;padding:10px">

    <label>Углеводы, г</label>
    <input name="carbs" type="number" min="0" max="100" step="0.1"
      required style="width:100%;padding:10px">

    <label>Приём пищи</label>
    <select name="meal" style="width:100%;padding:10px">
      <option>Завтрак</option>
      <option>Обед</option>
      <option>Ужин</option>
      <option>Перекус</option>
    </select>

    <button type="submit"
      style="width:100%;padding:13px;margin-top:16px">
      Добавить в дневник
    </button>
    <button type="button" id="manualCancel"
      style="width:100%;padding:12px;margin-top:8px">
      Отмена
    </button>
  </form>
`;
document.body.appendChild(manualDialog);

manualButton.addEventListener('click', () => manualDialog.showModal());
manualDialog.querySelector('#manualCancel').addEventListener('click', () =>
  manualDialog.close()
);

manualDialog.querySelector('#manualFoodForm').addEventListener('submit', async e => {
  e.preventDefault();

  const f = e.currentTarget;
  const values = Object.fromEntries(new FormData(f).entries());

  const amount = Number(values.amount);
  const kcal = Number(values.kcal);
  const protein = Number(values.protein);
  const fat = Number(values.fat);
  const carbs = Number(values.carbs);

  if (
    !values.name.trim() ||
    !Number.isFinite(amount) || amount <= 0 ||
    ![kcal,protein,fat,carbs].every(v => Number.isFinite(v) && v >= 0)
  ) {
    showToast('Проверь введённые значения');
    return;
  }

  const factor = amount / 100;

  const entry = {
    id: crypto.randomUUID(),
    name: values.name.trim(),
    meal: values.meal,
    amount,
    kcal: kcal * factor,
    protein: protein * factor,
    fat: fat * factor,
    carbs: carbs * factor,
    date: todayKey(),
    createdAt: Date.now()
  };

  await putEntry(entry);
  manualDialog.close();
  f.reset();
  await refresh();
  showToast('Добавлено в дневник');
  go('diaryView');
});

console.log(
  'Calorie AI: встроенный справочник загружен:',
  BUILTIN_FOODS.length,
  'продуктов'
);
