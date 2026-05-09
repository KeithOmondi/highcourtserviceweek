import { db } from '../config/db';
import { IUser } from '../interfaces/user.interface';

export const userService = {

  createUser: async (userData: Partial<IUser>): Promise<IUser> => {
    const {
      name,
      email,
      password,
      role,
      station            = null,
      is_verified        = false,
      verification_token = null,
      reset_password_token   = null,
      reset_password_expire  = null,
    } = userData;

    const query = `
      INSERT INTO users (
        name, email, password, role,
        station, is_verified, verification_token,
        reset_password_token, reset_password_expire
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
      RETURNING id, name, email, role, station, is_verified, created_at;
    `;
    const values = [
      name, email, password, role,
      station, is_verified, verification_token,
      reset_password_token, reset_password_expire,
    ];
    const { rows } = await db.query(query, values);
    return rows[0];
  },

  getUserByEmail: async (email: string): Promise<IUser | null> => {
    const { rows } = await db.query('SELECT * FROM users WHERE email = $1;', [email]);
    return rows[0] ?? null;
  },

  getUserById: async (id: number | string): Promise<IUser | null> => {
    const { rows } = await db.query(
      'SELECT id, name, email, role, station, is_verified, created_at FROM users WHERE id = $1;',
      [id]
    );
    return rows[0] ?? null;
  },

  updateUser: async (id: number | string, updateData: Partial<IUser>): Promise<IUser> => {
    const fields = Object.keys(updateData);
    const values = Object.values(updateData);

    if (fields.length === 0) throw new Error('No fields provided for update');

    const setClause = fields.map((f, i) => `${f} = $${i + 2}`).join(', ');

    const { rows } = await db.query(
      `UPDATE users SET ${setClause} WHERE id = $1
       RETURNING id, name, email, role, station, is_verified;`,
      [id, ...values]
    );
    return rows[0];
  },

  getUserByToken: async (tokenColumn: string, tokenValue: string): Promise<IUser | null> => {
    const { rows } = await db.query(
      `SELECT * FROM users WHERE ${tokenColumn} = $1;`,
      [tokenValue]
    );
    return rows[0] ?? null;
  },

  removeRefreshToken: async (token: string): Promise<void> => {
    await db.query('UPDATE users SET refresh_token = NULL WHERE refresh_token = $1;', [token]);
  },
};