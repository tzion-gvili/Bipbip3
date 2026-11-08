# העלאה ל-GitHub ופתיחה בטלפון

## 1. יצירת ה-repo

1. נכנסים ל-https://github.com/new (מחוברים כ-`tzion-gvili`)
2. Repository name: `Bipbip3`
3. Public
4. **לא** מסמנים README, .gitignore או license
5. Create repository

## 2. העלאת הקבצים

### בדפדפן (הכי פשוט)

בדף ה-repo החדש לוחצים **uploading an existing file**, מסמנים את כל 25 הקבצים מ-`C:\Coffeebar\Bipbip3` וגוררים אותם, ולוחצים **Commit changes**.
אין תת-תיקיות: כל התמונות נמצאות בקובץ אחד, `images.js` (בערך 8.7MB, מתחת למגבלה של 25MB).

### או עם git, ב-PowerShell:

```powershell
cd C:\Coffeebar\Bipbip3
git init
git add .
git commit -m "Bipbip3 - theory learning app"
git branch -M main
git remote add origin https://github.com/tzion-gvili/Bipbip3.git
git push -u origin main
```

בפעם הראשונה ייפתח חלון התחברות ל-GitHub.

## 3. הפעלת GitHub Pages

1. Settings → Pages
2. Source: **Deploy from a branch**
3. Branch: `main`, Folder: `/ (root)` → Save
4. אחרי דקה-שתיים האתר זמין בכתובת:

```
https://tzion-gvili.github.io/Bipbip3/
```

פותחים את הכתובת בטלפון, ואפשר להוסיף למסך הבית. ב-GitHub Pages גם סרטוני YouTube של פרק 12 עובדים בתוך האפליקציה.

## עדכון בהמשך

```powershell
cd C:\Coffeebar\Bipbip3
git add .
git commit -m "update"
git push
```

אם הטלפון מציג גרסה ישנה – מרעננים את הדף.
