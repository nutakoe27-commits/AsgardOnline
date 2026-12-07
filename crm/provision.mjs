import { DatabaseSync } from 'node:sqlite';
import { join } from 'node:path';
import { accessTables, provision, resetPassword } from './access.mjs';
const db = new DatabaseSync(join(process.env.ASGARD_DATA || 'data', 'world.sqlite'));
db.exec('PRAGMA busy_timeout=5000');
try {
  if (process.argv[2] === '--revoke') {
    const login = process.argv[3];
    if (!login) throw Error('Укажите имя сотрудника.');
    accessTables(db);
    db.exec('BEGIN IMMEDIATE');
    db.prepare('DELETE FROM crm_sessions WHERE login=?').run(login);
    const result = db.prepare('DELETE FROM crm_staff WHERE login=?').run(login);
    db.exec('COMMIT');
    console.log(result.changes ? 'Доступ отозван, сессии завершены.' : 'Сотрудник не найден.');
  } else if (process.argv[2] === '--reset-password') {
    const login = process.argv[3];
    const password = await resetPassword(db, login);
    console.log('Пароль изменён. Сессии завершены.\nЛогин:', login, '\nНовый пароль:', password);
  } else {
    const user = await provision(db, process.argv[2] || 'owner', process.argv[3] || 'owner');
    if (user)
      console.log(
        'Доступ в CRM создан. Сохраните эти данные.\nЛогин:',
        user.login,
        '\nПароль:',
        user.password,
      );
    else console.log('Сотрудник уже существует. Действующие данные входа сохранены.');
  }
} finally {
  db.close();
}
