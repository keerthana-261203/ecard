import './config/env.js';
import express from 'express';import helmet from 'helmet';import cors from 'cors';import cookieParser from 'cookie-parser';import {rateLimit} from 'express-rate-limit';
import {connectDatabase} from './config/database.js';import auth from './routes/auth.js';import cards from './routes/cards.js';import directory from './routes/directory.js';import {notFound,errors} from './middleware/errors.js';
const app=express();app.set('trust proxy',1);app.use(helmet());app.use(cors({origin:(process.env.FRONTEND_URL||'http://localhost:5173').split(',').map(x=>x.trim()),credentials:true}));app.use(express.json({limit:'1mb'}));app.use(cookieParser());
app.use('/api',rateLimit({windowMs:15*60*1000,limit:300,standardHeaders:'draft-7',legacyHeaders:false}));
app.use('/api',async(req,res,next)=>{try{await connectDatabase();next();}catch(e){next(Object.assign(new Error(e.message||'Database unavailable. Check PostgreSQL configuration.'),{status:503,cause:e}));}});
app.get('/api/health',(req,res)=>res.json({status:'ok'}));app.use('/api/auth',rateLimit({windowMs:15*60*1000,limit:30,standardHeaders:'draft-7',legacyHeaders:false}),auth);app.use('/api/cards',cards);app.use('/api/directory',directory);app.use(notFound);app.use(errors);export default app;
