import { Request, Response } from 'express';
import * as CourtService from '../services/court.service';

export const getCourts = async (req: Request, res: Response) => {
  try {
    const courts = await CourtService.getAllCourts();
    
    return res.status(200).json({
      success: true,
      count: courts.length,
      data: courts
    });
  } catch (error: any) {
    console.error('Error in getCourts controller:', error.message);
    return res.status(500).json({
      success: false,
      message: 'Failed to retrieve court stations'
    });
  }
};