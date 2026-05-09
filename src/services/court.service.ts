import { db } from "../config/db";
import { ICourt } from "../interfaces/court.interface";


export const getAllCourts = async (): Promise<ICourt[]> => {
  const query = `
    SELECT id, name 
    FROM courts 
    ORDER BY name ASC
  `;
  const { rows } = await db.query(query);
  return rows;
};

export const getCourtById = async (id: number): Promise<ICourt | null> => {
  const { rows } = await db.query('SELECT * FROM courts WHERE id = $1', [id]);
  return rows[0] || null;
};