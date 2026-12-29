# Merkalimentos · reglas para cada cambio

App de venta (index.html), backoffice web (admin/), catálogo de clientes (catalogo/) y manual de usuario (manual/). `main` se publica directo en GitHub Pages.

## Al publicar una versión nueva de la app

1. Antes de numerar: `git fetch` de main y rebase; si otro hilo ya tomó la versión, sube a la siguiente.
2. Cambia `APP_VERSION` en index.html, agrega la entrada en `NOVEDADES` y sube `CACHE` en sw.js.
3. **Manual de usuario (`manual/index.html`)**: en el mismo commit, actualiza el apartado del menú que cambió
   (texto en español sencillo, sin términos técnicos), cambia `MANUAL_VERSION`/`MANUAL_FECHA` y agrega un renglón
   en "Historial del manual". Si cambian permisos (`PERMISOS` o `ACC_ROL` en index.html), actualiza `MATRIZ`/`ACC`
   del manual y los `data-r` de los apartados. Si la función es solo para ciertos roles, márcala con `data-r` y la etiqueta `.only`.
4. Cambios del backoffice web (admin/) o del catálogo de clientes también se reflejan en su apartado del manual.
5. index.html es un solo script: dos funciones con el mismo nombre se pisan sin avisar (así dejó de abrir Recibos en 0.118.0).
   Antes de publicar, esto no debe imprimir nada: `grep -oP '^(async )?function \K\w+(?=\()' index.html | sort | uniq -d`
