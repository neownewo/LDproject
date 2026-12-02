<template>
<section class="content-admin">
  <header><h2>{{ kind==='sunteam'?'男主日卡套裝管理':'遊戲攻略管理' }}</h2><button @click="load" :disabled="busy">重新整理</button></header>
  <p v-if="error" role="alert" class="error">{{ error }}</p><p v-if="notice" role="status">{{ notice }}</p>
  <div v-if="kind==='sunteam'" class="character-toolbar"><button :disabled="busy" @click="openGroups">男主角色管理</button></div>
  <Teleport to="body">
    <div v-if="showGroups" class="character-overlay" @click.self="closeGroups" @keydown.esc="closeGroups">
      <section class="character-dialog editor" role="dialog" aria-modal="true" aria-label="男主角色管理">
        <header><h3>男主角色管理</h3><button :disabled="busy" @click="closeGroups">關閉</button></header>
        <p v-if="error" class="error" role="alert">{{error}}</p><p v-if="notice" role="status">{{notice}}</p>
        <div v-for="group in groups" :key="group.originalTitle" class="character-row">
          <label>中文名稱<input v-model.trim="group.title" :disabled="busy" /></label>
          <label>英文名稱<input v-model.trim="group.level" :disabled="busy" /></label>
          <label class="check"><input type="checkbox" v-model="group.character_visible" :disabled="busy" /> 顯示男主</label>
          <button :disabled="busy" @click="saveGroup(group)">儲存角色設定</button>
        </div>
      </section>
    </div>
  </Teleport>
  <form @submit.prevent="save" class="editor">
    <h3>{{ form.id?'編輯資料':'新增資料' }}</h3>
    <fieldset :disabled="busy">
      <label v-if="kind==='sunteam'">角色<select v-model="form.title" required @change="selectCharacter"><option disabled value="">請選擇角色</option><option v-for="group in characterOptions" :key="group.title" :value="group.title">{{group.title}}{{group.character_visible?'':'（已隱藏）'}}</option></select></label>
      <template v-else><label>分類<select v-model="form.level" required><option v-for="[v,n] in options" :key="v" :value="v">{{ n }}</option></select></label><label>攻略標題<input v-model="form.title" required /></label></template>
      <label v-if="kind==='guides'">攻略類別<input v-model="form.category" required /></label>
      <label>{{ kind==='sunteam'?'日卡名稱':'簡介' }}<textarea v-model="form.summary" /></label>
      <label v-if="kind==='sunteam'">補充說明<textarea v-model="form.description" /></label>
      <label v-if="kind==='guides'">作者<input v-model="form.writer" /></label>
      <label v-if="kind==='guides'">日期<input type="date" v-model="form.date" /></label>
      <label>標籤（逗號或頓號分隔）<input v-model="form.tags" /></label>
      <label>縮圖網址或 GitHub 靜態路徑<input v-model="form.image" /></label>
      <label>上傳縮圖（自動壓縮）<input type="file" accept="image/*" @change="upload" /></label>
      <img v-if="form.image" :src="form.image" class="preview" alt="縮圖預覽" />
      <label>文章連結<input v-model="form.link" /></label>
      <label>站內路由<input v-model="form.route" /></label>
      <label>排序<input type="number" min="0" step="1" v-model.number="form.sort_order" required /></label>
      <label class="check"><input type="checkbox" v-model="form.is_published" /> 單筆公開發布</label>
      <div class="actions"><button type="submit">{{ form.id?'儲存修改':'新增' }}</button><button type="button" @click="reset">取消／清空</button></div>
    </fieldset>
  </form>
  <header><h3>資料列表（{{ filtered.length }} / {{ rows.length }}）</h3><input v-model="search" placeholder="搜尋名稱、分類、標籤" /></header>
  <p v-if="!filtered.length">沒有符合條件的資料</p>
  <article v-for="row in filtered" :key="row.id" class="entry">
    <img v-if="row.image" :src="row.image" alt="" />
    <div><strong>{{ kind==='sunteam'?row.summary:row.title }}</strong><p>{{ row.level }} · {{ row.category || row.title }} · {{ row.is_published?'公開':'草稿' }} · 排序 {{ row.sort_order }}</p></div>
    <div class="actions"><button :disabled="busy" @click="edit(row)">編輯</button><button :disabled="busy" @click="remove(row)">刪除</button></div>
  </article>
</section>
</template>
<script setup>
import { ref, computed, onMounted } from 'vue'
import { adminContent, uploadAdminImage } from '../../services/adminService'
import { compressImage, blobToDataUrl } from '../../utils/imageCompression'
const props=defineProps({kind:{type:String,required:true}})
const options=computed(()=>[['beginner','新手'],['intermediate','中級'],['advanced','高級'],['leisure','休閒']])
const rows=ref([]), busy=ref(false), error=ref(''), notice=ref(''), search=ref('')
const groups=ref([]), showGroups=ref(false)
const characterOptions=computed(()=>[...new Map(rows.value.map(r=>[r.title,{title:r.title,level:r.level,character_visible:r.character_visible!==false}])).values()])
function openGroups(){groups.value=characterOptions.value.map(g=>({...g,originalTitle:g.title}));showGroups.value=true}
function closeGroups(){if(!busy.value)showGroups.value=false}
function selectCharacter(){const g=characterOptions.value.find(g=>g.title===form.value.title);form.value.level=g?.level||''}
const blank=()=>({level:props.kind==='sunteam'?'':options.value[0][0],title:'',category:'',date:'',summary:'',tags:'',image:'',link:'',route:'',writer:'',description:'',sort_order:Math.max(0,...rows.value.map(r=>r.sort_order))+1,is_published:false})
const form=ref(blank())
const filtered=computed(()=>rows.value.filter(r=>[r.level,r.title,r.summary,r.category,r.tags].join(' ').toLowerCase().includes(search.value.toLowerCase())))
function reset(){form.value=blank()}
function edit(row){form.value={...row};notice.value='';error.value=''}
async function run(fn){if(busy.value)return;busy.value=true;error.value='';notice.value='';try{await fn()}catch(e){error.value=e.message}finally{busy.value=false}}
async function reload(){rows.value=await adminContent(props.kind);if(!form.value.id && !form.value.title) form.value.sort_order=Math.max(0,...rows.value.map(r=>r.sort_order))+1}
function saveGroup(group){return run(async()=>{const old=group.originalTitle;await adminContent('sunteam','PATCH',{...group,characterSettings:true});await reload();if(form.value.title===old){form.value.title=group.title;selectCharacter()}group.originalTitle=group.title;notice.value='角色設定已儲存'})}
function load(){return run(reload)}
function save(){return run(async()=>{const id=form.value.id;if(props.kind==='sunteam'){selectCharacter();if(!form.value.level)throw Error('請選擇有效角色')}await adminContent(props.kind,id?'PATCH':'POST',form.value,id);notice.value='儲存成功';await reload();reset()})}
function remove(row){if(!window.confirm('確定刪除這筆資料？'))return;return run(async()=>{await adminContent(props.kind,'DELETE',null,row.id);if(form.value.id===row.id)reset();notice.value='刪除成功';await reload()})}
function upload(event){const file=event.target.files?.[0];event.target.value='';if(!file)return;return run(async()=>{const c=await compressImage(file);const result=await uploadAdminImage({data:await blobToDataUrl(c.blob),mimeType:c.type});form.value.image=result.url;notice.value='圖片已上傳，請儲存資料'})}
onMounted(load)
</script>
<style scoped>
.content-admin{background:white;border:1px solid #e1e4ec;border-radius:24px;padding:20px;margin-top:16px}.content-admin header,.actions{display:flex;gap:10px;align-items:center;justify-content:space-between;flex-wrap:wrap}.editor{border:1px solid #e1e4ec;border-radius:16px;padding:14px;margin:14px 0}.editor fieldset{border:0;padding:0;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}.editor label{display:grid;gap:5px;font-size:13px}.editor .check{display:flex;align-items:center}.content-admin input:not([type=checkbox]),textarea,select{box-sizing:border-box;width:100%;padding:9px;border:1px solid #d9dde6;border-radius:10px;font:inherit}.content-admin button{border:1px solid #d9dde6;background:#f5f4ff;color:#5653a8;border-radius:10px;padding:9px;cursor:pointer}.content-admin button:disabled{opacity:.5}.entry{display:flex;align-items:center;gap:12px;border-top:1px solid #e1e4ec;padding:12px 0}.entry>div:nth-last-child(2){flex:1;min-width:0;overflow-wrap:anywhere}.entry p{font-size:12px;color:#777}.entry img,.preview{width:74px;height:74px;object-fit:contain}.error{color:#b52f47}@media(max-width:600px){.editor fieldset{grid-template-columns:1fr}.entry{flex-wrap:wrap}}
.character-toolbar{display:flex;justify-content:flex-end;margin:12px 0}.character-overlay{position:fixed;inset:0;z-index:10000;background:#0006;display:flex;align-items:center;justify-content:center;padding:12px;box-sizing:border-box}.character-dialog{background:white;width:min(760px,100%);max-height:85vh;overflow:auto;box-sizing:border-box;color:#252938}.character-dialog header{display:flex;align-items:center;justify-content:space-between}.character-dialog input:not([type=checkbox]){width:100%;box-sizing:border-box;padding:9px;border:1px solid #d9dde6;border-radius:10px;font:inherit}.character-dialog button{border:1px solid #d9dde6;background:#f5f4ff;color:#5653a8;border-radius:10px;padding:9px;cursor:pointer}.character-row{display:grid;grid-template-columns:1fr 1fr auto auto;align-items:end;gap:10px;border-top:1px solid #e1e4ec;padding:12px 0}@media(max-width:600px){.character-row{grid-template-columns:1fr 1fr}.character-dialog input{font-size:16px}}
</style>
