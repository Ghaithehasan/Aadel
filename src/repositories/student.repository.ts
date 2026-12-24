import type pg from "pg";

export interface Student {
  id: string;
  fullName: string;
  email: string;
  createdAt: Date;
}

export interface StudentWithHash extends Student {
  passwordHash: string;
}

const publicColumns = `id, full_name AS "fullName", email, created_at AS "createdAt"`;
const allColumns = `${publicColumns}, password_hash AS "passwordHash"`;

export function createStudentRepository(pool: pg.Pool) {
  return {
    async create(fullName: string, email: string, passwordHash: string): Promise<Student> {
      const { rows } = await pool.query<Student>(
        `INSERT INTO aadel.students (full_name, email, password_hash)
         VALUES ($1, $2, $3) RETURNING ${publicColumns}`,
        [fullName, email, passwordHash],
      );
      return rows[0]!;
    },

    async findByEmail(email: string): Promise<StudentWithHash | undefined> {
      const { rows } = await pool.query<StudentWithHash>(
        `SELECT ${allColumns} FROM aadel.students WHERE email = $1`,
        [email],
      );
      return rows[0];
    },

    async findById(id: string): Promise<StudentWithHash | undefined> {
      const { rows } = await pool.query<StudentWithHash>(
        `SELECT ${allColumns} FROM aadel.students WHERE id = $1`,
        [id],
      );
      return rows[0];
    },

    async update(id: string, changes: { fullName?: string; email?: string }): Promise<Student | undefined> {
      const { rows } = await pool.query<Student>(
        `UPDATE aadel.students
         SET full_name = COALESCE($2, full_name), email = COALESCE($3, email)
         WHERE id = $1 RETURNING ${publicColumns}`,
        [id, changes.fullName ?? null, changes.email ?? null],
      );
      return rows[0];
    },
  };
}

export type StudentRepository = ReturnType<typeof createStudentRepository>;
