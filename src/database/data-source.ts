import { DataSource, DataSourceOptions } from 'typeorm';
import { config } from 'dotenv';
import { join } from 'path';

// Carga las variables de entorno si existen (ej. en desarrollo local)
config();

export const dataSourceOptions: DataSourceOptions = {
  type: 'postgres',
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT || '5432', 10),
  username: process.env.DB_USER || 'billing_user',
  password: process.env.DB_PASSWORD || 'billing_password',
  database: process.env.DB_NAME || 'billing_db',
  // Especifica dónde están las entidades
  entities: [join(__dirname, '../**/*.entity{.ts,.js}')],
  // Especifica dónde están/irán las migraciones
  migrations: [join(__dirname, '../migrations/*{.ts,.js}')],
  // Importante: No usar synchronize en producción, usar migraciones
  synchronize: false,
};

const dataSource = new DataSource(dataSourceOptions);

export default dataSource;
