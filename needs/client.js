/* Shared household needs. Embedded into the calendar HTML by needs/build.cjs. */
var Needs = (function () {
    var state = { categories: [], items: [], viewer: null, revision: -1 }, busy = false, filter = 'open', editing = null, categoryEditing = null, clockOffset = 0;
    function el(id) { return document.getElementById(id); }
    function t(a, e) { return currentLang === 'ar' ? a : e; }
    function node(tag, text, className) { var n = document.createElement(tag); if (text !== undefined) n.textContent = text; if (className) n.className = className; return n; }
    function button(text, fn, className) { var b = node('button', text, 'button ' + (className || '')); b.type = 'button'; b.onclick = fn; return b; }
    function categoryName(c) { return currentLang === 'en' ? c.nameEn || c.name : c.name; }
    function now() { return Date.now() + clockOffset; }
    function dateKey(date) { return date.getFullYear() + '-' + ('0' + (date.getMonth() + 1)).slice(-2) + '-' + ('0' + date.getDate()).slice(-2); }
    function admin() { return !!(CalendarAPI.getToken() && state.viewer && state.viewer.role === 'admin'); }
    function canEdit(item) { return !!(CalendarAPI.getToken() && state.viewer && (admin() || item.createdBy === state.viewer.id)); }
    function forDate(date) { var key = dateKey(date); return state.items.filter(function (i) { return i.deadline === key; }); }
    function message(value, error) { el('needs-status').textContent = value; el('needs-status').className = error ? 'needs-error' : ''; }
    function age(item) {
        var minutes = Math.max(0, Math.floor(((item.completedAt || now()) - item.createdAt) / 60000));
        var days = Math.floor(minutes / 1440), hours = Math.floor(minutes % 1440 / 60), mins = minutes % 60;
        var duration = days ? days + t(' يوم، ', 'd ') + hours + t(' ساعة', 'h') : hours ? hours + t(' ساعة، ', 'h ') + mins + t(' دقيقة', 'm') : minutes + t(' دقيقة', 'm');
        return (item.completedAt ? t('اكتمل بعد ', 'Completed after ') : t('موجود منذ ', 'Waiting for ')) + duration;
    }
    function updateAges() {
        if (document.hidden) return;
        document.querySelectorAll('[data-needs-age]').forEach(function (n) { var item = state.items.find(function (i) { return i.id === n.getAttribute('data-needs-age'); }); if (item) n.textContent = age(item); });
    }
    function receive(data) {
        if (!data || !Array.isArray(data.categories) || !Array.isArray(data.items)) return;
        if (data.revision < state.revision) return;
        var changed = state.revision !== data.revision || JSON.stringify(state.viewer) !== JSON.stringify(data.viewer);
        state = data; if (data.serverTime) clockOffset = data.serverTime - Date.now();
        try { localStorage.calendarNeeds = JSON.stringify({ categories: data.categories, items: data.items, revision: data.revision, viewer: null }); } catch (e) { }
        var count = state.items.filter(function (i) { return !i.completedAt; }).length;
        el('needs-count').textContent = count;
        if (changed && currentCalendarView === 'needs') render();
        return changed;
    }
    function refresh() {
        message(t('جارٍ التحديث…', 'Refreshing…'));
        return CalendarAPI.request('/api/needs').then(function (data) {
            if (!data.needs) throw new Error(data.error || t('حدّث ملفات الخادم أولاً.', 'Update the server files first.'));
            receive(data.needs); render(); message(t('محدّث · مشترك مع الجميع', 'Up to date · Shared with everyone'));
            refreshCalendar();
        }).catch(function (e) { message(e.message || t('تعذر الاتصال بالخادم. القائمة المحفوظة للقراءة فقط.', 'Server unavailable. The saved list is read-only.'), true); });
    }
    function refreshCalendar() {
        refreshVisibleCalendarNotesAndIndicators();
        if (currentCalendarView === 'day') renderDayView(activeDayViewDate, true);
        if (currentCalendarView === 'year') renderYearView(activeYearViewYear);
        if (currentDayDetailId && !document.getElementById('day-detail-modal').contains(document.activeElement)) renderDayDetailModalContent(currentDayDetailId);
    }
    function mutate(kind, payload, done) {
        if (busy) return;
        if (!CalendarAPI.getToken() || !state.viewer) { openAuthModal(); return; }
        busy = true; el('needs-save').disabled = true; el('needs-category-save').disabled = true;
        message(t('جارٍ الحفظ…', 'Saving…'));
        CalendarAPI.request('/api/needs/' + kind, { method: 'POST', body: payload }).then(function (data) {
            if (!data.success || !data.needs) throw new Error(data.error || t('لم يتم الحفظ.', 'Not saved.'));
            receive(data.needs); if (done) done(); render(); refreshCalendar();
            message(t('تم الحفظ للجميع.', 'Saved for everyone.'));
        }).catch(function (e) {
            message((e.message || t('تعذر الاتصال بالخادم.', 'Server unavailable.')) + ' ' + t('لم يتم حفظ التغيير؛ بياناتك ما زالت في النموذج.', 'Change not saved; your form is still here.'), true);
        }).then(function () { busy = false; el('needs-save').disabled = false; el('needs-category-save').disabled = false; });
    }
    function showItemForm(categoryId, item) {
        if (!CalendarAPI.getToken() || !state.viewer) { openAuthModal(); return; }
        editing = item ? { id: item.id, version: item.version } : null;
        var select = el('needs-item-category'); select.innerHTML = '';
        state.categories.forEach(function (c) { var o = node('option', categoryName(c)); o.value = c.id; select.appendChild(o); });
        select.value = item ? item.categoryId : categoryId;
        el('needs-item-title').value = item ? item.title : '';
        el('needs-item-deadline').value = item ? item.deadline || '' : '';
        el('needs-form-heading').textContent = item ? t('تعديل العنصر', 'Edit item') : t('إضافة احتياج', 'Add a need');
        el('needs-composer').hidden = false;
        el('needs-item-title').focus(); el('needs-composer').scrollIntoView({ block: 'center' });
    }
    function saveItem(event) {
        event.preventDefault();
        var title = el('needs-item-title').value.trim(); if (!title) { el('needs-item-title').focus(); return; }
        var payload = { action: editing ? 'edit' : 'add', title: title, categoryId: el('needs-item-category').value, deadline: el('needs-item-deadline').value || null };
        if (editing) { payload.id = editing.id; payload.version = editing.version; }
        mutate('items', payload, function () { el('needs-composer').hidden = true; editing = null; });
    }
    function categoryForm(category) {
        categoryEditing = category ? { id: category.id, version: category.version } : null;
        el('needs-category-name').value = category ? category.name : '';
        el('needs-category-name-en').value = category ? category.nameEn || '' : '';
        el('needs-category-form').hidden = false; el('needs-category-name').focus();
    }
    function saveCategory(event) {
        event.preventDefault();
        var payload = { action: categoryEditing ? 'edit' : 'add', name: el('needs-category-name').value.trim(), nameEn: el('needs-category-name-en').value.trim() };
        if (categoryEditing) { payload.id = categoryEditing.id; payload.version = categoryEditing.version; }
        mutate('categories', payload, function () { el('needs-category-form').hidden = true; categoryEditing = null; });
    }
    function itemRow(item) {
        var row = node('article', undefined, 'needs-item' + (item.completedAt ? ' is-done' : '')); row.id = 'needs-row-' + item.id;
        var check = button(item.completedAt ? '☑' : '☐', function () { mutate('items', { action: 'complete', id: item.id, version: item.version, completed: !item.completedAt }); }, 'needs-check');
        check.setAttribute('aria-label', (item.completedAt ? t('إعادة فتح: ', 'Reopen: ') : t('إكمال: ', 'Complete: ')) + item.title);
        check.setAttribute('role', 'checkbox'); check.setAttribute('aria-checked', String(!!item.completedAt)); row.appendChild(check);
        var info = node('div', undefined, 'needs-item-info'); info.appendChild(node('strong', item.title));
        var meta = node('div', undefined, 'needs-meta'); var ageEl = node('span', age(item)); ageEl.setAttribute('data-needs-age', item.id);
        meta.appendChild(ageEl); meta.appendChild(node('span', ' · ' + (item.author || ''))); info.appendChild(meta);
        if (item.deadline) {
            var late = !item.completedAt && item.deadline < dateKey(new Date(now()));
            var due = button((late ? t('متأخر · ', 'Overdue · ') : t('الموعد · ', 'Due · ')) + item.deadline, function () {
                var d = item.deadline.split('-').map(Number); switchCalendarView('day', new Date(d[0], d[1] - 1, d[2]));
            }, 'needs-deadline' + (late ? ' is-overdue' : ''));
            info.appendChild(due);
        } else info.appendChild(node('small', t('بدون موعد', 'No deadline'), 'needs-meta'));
        row.appendChild(info);
        if (canEdit(item)) {
            var actions = node('div', undefined, 'needs-item-actions');
            actions.appendChild(button(t('تعديل', 'Edit'), function () { showItemForm(item.categoryId, item); }));
            actions.appendChild(button(t('حذف', 'Delete'), function () {
                if (confirm(t('حذف هذا العنصر للجميع؟\n', 'Delete this item for everyone?\n') + item.title)) mutate('items', { action: 'delete', id: item.id, version: item.version });
            })); row.appendChild(actions);
        }
        return row;
    }
    function render() {
        if (!el('needs-categories')) return;
        el('needs-admin-tools').hidden = !admin();
        var query = el('needs-search').value.trim().toLowerCase(), list = el('needs-categories'); list.innerHTML = '';
        el('needs-add-category').textContent = t('+ قسم جديد', '+ New category');
        state.categories.forEach(function (cat) {
            var section = node('section', undefined, 'needs-category');
            var heading = node('div', undefined, 'needs-category-heading');
            var items = state.items.filter(function (i) { return i.categoryId === cat.id; });
            heading.appendChild(node('h3', categoryName(cat) + ' (' + items.filter(function (i) { return !i.completedAt; }).length + ')'));
            heading.appendChild(button(t('+ إضافة عنصر', '+ Add item'), function () { showItemForm(cat.id); }, 'btn-primary-action'));
            if (admin()) {
                heading.appendChild(button(t('تعديل القسم', 'Edit category'), function () { categoryForm(cat); }));
                var del = button(t('حذف القسم', 'Delete category'), function () {
                    if (confirm(t('حذف القسم الفارغ؟ ', 'Delete empty category? ') + categoryName(cat))) mutate('categories', { action: 'delete', id: cat.id, version: cat.version });
                });
                del.disabled = items.length > 0; del.title = t('انقل أو احذف العناصر أولاً، بما فيها المكتملة.', 'Move or remove all items, including completed ones, first.'); heading.appendChild(del);
            }
            section.appendChild(heading);
            var visible = items.filter(function (i) { return (filter === 'all' || (filter === 'done' ? !!i.completedAt : !i.completedAt)) && (!query || (i.title + ' ' + i.author).toLowerCase().indexOf(query) >= 0); });
            visible.sort(function (a, b) { return (a.deadline || '9999').localeCompare(b.deadline || '9999') || a.createdAt - b.createdAt; });
            visible.forEach(function (i) { section.appendChild(itemRow(i)); });
            if (!visible.length) section.appendChild(node('p', t('لا توجد عناصر في هذا العرض.', 'No items in this view.'), 'needs-empty'));
            list.appendChild(section);
        });
        if (!state.categories.length) list.appendChild(node('p', t('لا توجد أقسام بعد. يستطيع المسؤول إضافة قسم جديد.', 'No categories yet. An admin can add one.')));
    }
    function openItem(id) {
        if (currentDayDetailId) closeDayDetailModal();
        filter = 'all'; el('needs-filter').value = 'all'; el('needs-search').value = '';
        switchCalendarView('needs');
        var row = el('needs-row-' + id); if (row) { row.tabIndex = -1; row.focus(); row.scrollIntoView({ block: 'center' }); }
    }
    function deadlineNodes(parentId, target, compact) {
        target.innerHTML = ''; var items = forDate(calendarDateFromId(parentId));
        items.forEach(function (item) {
            var b = button((item.completedAt ? '✓ ' : '🛒 ') + item.title, function (event) { if (event) event.stopPropagation(); openItem(item.id); }, 'needs-calendar-link' + (item.completedAt ? ' is-done' : ''));
            b.title = item.title + ' · ' + age(item); target.appendChild(b);
        });
        target.hidden = !items.length;
    }
    function mountCell(cell, parentId) {
        var target = cell.querySelector('.needs-calendar-items');
        if (!target) { target = node('div', undefined, 'needs-calendar-items'); cell.appendChild(target); }
        deadlineNodes(parentId, target, true);
    }
    function show() { closeSidebar(); render(); refresh(); }
    function init() {
        try { var cached = JSON.parse(localStorage.calendarNeeds || 'null'); if (cached && cached.categories && cached.items) { state = cached; state.viewer = null; state.revision = -1; } } catch (e) { }
        el('needs-composer').onsubmit = saveItem;
        el('needs-category-form').onsubmit = saveCategory;
        el('needs-search').oninput = render;
        el('needs-filter').onchange = function () { filter = this.value; render(); };
        el('needs-add-category').onclick = function () { categoryForm(null); };
        setInterval(updateAges, 60000);
    }
    return { init: init, receive: receive, show: show, render: render, refresh: refresh, forDate: forDate, mountCell: mountCell, deadlineNodes: deadlineNodes, openItem: openItem, dateKey: dateKey, age: age, clearViewer: function () { state.viewer = null; if (currentCalendarView === 'needs') render(); } };
})();
