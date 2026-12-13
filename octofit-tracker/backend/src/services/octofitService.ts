import mongoose from 'mongoose';
import { Activity, Team, User, Workout } from '../models/index.js';

export async function listActivities() {
  return (await Activity.find().lean()).map((activity) => ({
    ...activity,
    user: activity.user.toString(),
    team: activity.team.toString(),
  }));
}

export async function createActivity(input: unknown) {
  if (!input || typeof input !== 'object') {
    throw Object.assign(new Error('A valid activity payload is required'), { status: 400 });
  }

  const { userId, teamId, type, minutes } = input as {
    userId?: unknown;
    teamId?: unknown;
    type?: unknown;
    minutes?: unknown;
  };

  if (
    typeof userId !== 'string'
    || typeof teamId !== 'string'
    || typeof type !== 'string'
    || type.trim().length === 0
    || typeof minutes !== 'number'
    || !Number.isFinite(minutes)
    || minutes <= 0
  ) {
    throw Object.assign(new Error('userId, teamId, type, and positive minutes are required'), { status: 400 });
  }

  if (!mongoose.isValidObjectId(userId) || !mongoose.isValidObjectId(teamId)) {
    throw Object.assign(new Error('Invalid user or team ID'), { status: 400 });
  }

  const [user, team] = await Promise.all([
    User.findById(userId).lean(),
    Team.findById(teamId).lean(),
  ]);
  if (!user || !team) {
    throw Object.assign(new Error('User or team not found'), { status: 404 });
  }

  const activity = await Activity.create({
    user: userId,
    team: teamId,
    type: type.trim(),
    minutes,
    points: minutes,
    occurredAt: new Date(),
  });

  return {
    ...activity.toObject(),
    user: activity.user.toString(),
    team: activity.team.toString(),
  };
}

export async function listTeams() {
  return (await Team.find().lean()).map((team) => ({
    ...team,
    members: team.members.map((member) => member.toString()),
  }));
}

export async function createTeam(input: unknown) {
  if (!input || typeof input !== 'object') {
    throw Object.assign(new Error('A valid team payload is required'), { status: 400 });
  }

  const { name, mascot, members = [] } = input as {
    name?: unknown;
    mascot?: unknown;
    members?: unknown;
  };
  if (typeof name !== 'string' || name.trim().length === 0) {
    throw Object.assign(new Error('Team name is required'), { status: 400 });
  }
  if (typeof mascot !== 'string' || mascot.trim().length === 0) {
    throw Object.assign(new Error('Team mascot is required'), { status: 400 });
  }
  if (!Array.isArray(members) || members.some((member) => typeof member !== 'string' || !mongoose.isValidObjectId(member))) {
    throw Object.assign(new Error('Team members must be valid user IDs'), { status: 400 });
  }

  const existingUsers = await User.find({ _id: { $in: members } }).select('_id').lean();
  if (existingUsers.length !== new Set(members).size) {
    throw Object.assign(new Error('A team member was not found'), { status: 404 });
  }

  const team = await Team.create({
    name: name.trim(),
    mascot: mascot.trim(),
    members,
  });
  await User.updateMany({ _id: { $in: members } }, { $set: { team: team._id } });

  return {
    ...team.toObject(),
    members: team.members.map((member) => member.toString()),
  };
}

export async function getLeaderboard() {
  const totals = await Activity.aggregate<{ _id: mongoose.Types.ObjectId; totalPoints: number }>([
    { $group: { _id: '$team', totalPoints: { $sum: '$points' } } },
  ]);
  const teams = await Team.find({
    _id: { $in: totals.map((entry) => entry._id) },
  }).lean();
  const teamNames = new Map(teams.map((team) => [team._id.toString(), team.name]));

  return totals
    .map((entry) => ({
      teamName: teamNames.get(entry._id.toString()) ?? 'Unknown team',
      totalPoints: entry.totalPoints,
    }))
    .sort((left, right) => right.totalPoints - left.totalPoints || left.teamName.localeCompare(right.teamName))
    .map((entry, index) => ({ ...entry, rank: index + 1 }));
}

export async function suggestWorkouts(userEmail: string) {
  const user = await User.findOne({ email: userEmail }).lean();
  if (!user) {
    throw Object.assign(new Error('User not found'), { status: 404 });
  }

  const recentActivity = await Activity.findOne({ user: user._id }).sort({ occurredAt: -1 }).lean();
  const activityType = typeof recentActivity?.type === 'string' ? recentActivity.type.toLowerCase() : '';
  const goal = typeof user.fitnessGoal === 'string' ? user.fitnessGoal.toLowerCase() : '';

  const focus = activityType === 'run' || goal === 'endurance'
    ? 'endurance'
    : activityType === 'strength' || goal === 'strength'
      ? 'strength'
      : goal || activityType || 'mobility';

  const workouts = await Workout.find({ focus }).lean();
  if (workouts.length === 0) {
    const fallback = await Workout.find().lean();
    if (fallback.length === 0) return [];
  }

  const suggestions = workouts.length > 0
    ? workouts
    : await Workout.find().lean();

  return suggestions.slice(0, 1).map((workout) => ({
    ...workout,
    reason: recentActivity
      ? `Matched your recent ${activityType || 'activity'} activity and ${goal || 'fitness'} goal.`
      : `Matched your ${goal || 'fitness'} goal.`,
  }));
}

export { User };
