import { FileText, Calendar, User, CreditCard } from "lucide-react";

const activities = [
  {
    id: 1,
    type: "appointment",
    icon: Calendar,
    title: "New appointment scheduled",
    description: "John Doe - Dental Cleaning",
    time: "2 minutes ago",
    color: "text-blue-600 bg-blue-50",
  },
  {
    id: 2,
    type: "payment",
    icon: CreditCard,
    title: "Payment received",
    description: "$150 from Sarah Wilson",
    time: "15 minutes ago",
    color: "text-green-600 bg-green-50",
  },
  {
    id: 3,
    type: "record",
    icon: FileText,
    title: "Medical record updated",
    description: "Mike Johnson - Treatment notes",
    time: "1 hour ago",
    color: "text-purple-600 bg-purple-50",
  },
  {
    id: 4,
    type: "patient",
    icon: User,
    title: "New patient registered",
    description: "Emma Davis - Initial consultation",
    time: "2 hours ago",
    color: "text-orange-600 bg-orange-50",
  },
];

export default function RecentActivity() {
  return (
    <div className="bg-white rounded-xl shadow-sm border border-dental-200 p-6">
      <h3 className="text-lg font-semibold text-dental-900 mb-4">
        Recent Activity
      </h3>
      <div className="space-y-4">
        {activities.map((activity) => (
          <div key={activity.id} className="flex items-start space-x-3">
            <div className={`p-2 rounded-lg ${activity.color}`}>
              <activity.icon className="w-4 h-4" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-dental-900">
                {activity.title}
              </p>
              <p className="text-sm text-dental-600">{activity.description}</p>
              <p className="text-xs text-dental-400 mt-1">{activity.time}</p>
            </div>
          </div>
        ))}
      </div>
      <button className="w-full mt-4 text-sm text-primary-600 hover:text-primary-700 font-medium">
        View all activities
      </button>
    </div>
  );
}
